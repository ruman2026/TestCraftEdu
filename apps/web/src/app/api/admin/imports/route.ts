import { createWriteStream } from 'node:fs';
import { mkdtemp, open, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { uploadHeadersInput, uploadResponseSchema } from '@/dto/admin/imports.schema';
import { requireApiAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { getAssetStore, stagingPrefix } from '@/lib/imports/asset-store';
import { deletePrefix, sweepUploadTmp } from '@/lib/imports/cleanup';
import { createBatch, IMPORT_MAX_BYTES } from '@/lib/imports/batch';
import { enqueueValidation } from '@/lib/imports/enqueue';
import {
  PACKAGE_MAX_BYTES,
  PackageError,
  readPackage,
  rewriteFileRefs,
} from '@/lib/imports/package';
import { getLogger } from '@/lib/logger';
import { uuidv7 } from '@hsc/db';
import { errorFields } from '@hsc/runtime';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };
const err = (status: number, error: string, message?: string) =>
  NextResponse.json(message ? { error, message } : { error }, { status, headers: NO_STORE });

/** Cookie-authenticated POST that is not a server action: refuse anything not sent from our own pages. */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const env = getEnv();
  const allowed = new Set([
    new URL(env.BETTER_AUTH_URL).origin,
    ...env.BETTER_AUTH_TRUSTED_ORIGINS.map((o) => new URL(o).origin),
  ]);
  return allowed.has(origin);
}

class TooBig extends Error {}

/** POST /api/admin/imports: the body is the file itself (JSON or ZIP). Streamed to a temp file, never held whole. */
export async function POST(req: NextRequest) {
  const access = await requireApiAccess('import.run'); // authorize before anything else
  if (!access.ok) return access.response;
  if (!sameOrigin(req)) return err(403, 'BAD_ORIGIN');

  const headers = uploadHeadersInput.safeParse({
    fileName: safeDecode(req.headers.get('x-file-name') ?? ''),
    mode: req.headers.get('x-import-mode') ?? '',
  });
  if (!headers.success || !req.body) return err(400, 'BAD_REQUEST');
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > PACKAGE_MAX_BYTES) return err(413, 'TOO_LARGE');

  const tmpRoot = process.env['IMPORT_TMP_DIR'] ?? os.tmpdir();
  await sweepUploadTmp(tmpRoot);
  const dir = await mkdtemp(path.join(tmpRoot, 'hsc-import-'));
  const file = path.join(dir, 'upload');
  const batchId = uuidv7();
  // Staged images are removed again unless a batch was created for them.
  let keepStaged = false;
  let stagedAny = false;
  try {
    let n = 0;
    const hash = createHash('sha256');
    await pipeline(
      Readable.fromWeb(req.body as import('node:stream/web').ReadableStream<Uint8Array>),
      new Transform({
        transform(chunk: Buffer, _enc, cb) {
          n += chunk.length;
          if (n > PACKAGE_MAX_BYTES) return cb(new TooBig());
          hash.update(chunk);
          cb(null, chunk);
        },
      }),
      createWriteStream(file),
    );
    const fileSha256 = hash.digest('hex');
    const fh = await open(file, 'r');
    const head = Buffer.alloc(4);
    try {
      await fh.read(head, 0, 4, 0);
    } finally {
      await fh.close();
    }
    const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 3 && head[3] === 4;

    let bytes: Buffer;
    let assets: Awaited<ReturnType<typeof readPackage>>['assets'] = [];
    if (isZip) {
      stagedAny = true;
      const pkg = await readPackage(file, getAssetStore(), batchId);
      assets = pkg.assets;
      let doc: unknown;
      try {
        doc = JSON.parse(pkg.recordsJson.toString('utf8'));
      } catch {
        return err(422, 'NOT_JSON');
      }
      bytes = Buffer.from(JSON.stringify(rewriteFileRefs(doc, assets)));
    } else {
      if (n > IMPORT_MAX_BYTES) return err(413, 'TOO_LARGE');
      bytes = await readFile(file);
    }

    const r = await createBatch(getPrisma(), access.session.user, {
      fileName: headers.data.fileName,
      bytes,
      mode: headers.data.mode,
      assets,
      fileSha256,
      batchId,
    });
    if (!r.ok) {
      const status = r.error === 'too_large' ? 413 : r.error === 'too_many_waiting' ? 429 : 422;
      return err(status, r.error.toUpperCase());
    }
    keepStaged = true;
    const queued = await enqueueValidation(r.batchId).catch(() => false);
    if (!queued)
      getLogger().warn('import validation not queued; reconcile will retry', {
        batchId: r.batchId,
      });
    return NextResponse.json(
      uploadResponseSchema.parse({
        batchId: r.batchId,
        alreadyImportedAt: r.alreadyImportedAt?.toISOString() ?? null,
      }),
      { status: 201, headers: NO_STORE },
    );
  } catch (e) {
    if (e instanceof TooBig) return err(413, 'TOO_LARGE');
    if (e instanceof PackageError) return err(422, e.code, e.message);
    getLogger().error('import upload failed', errorFields(e));
    return err(500, 'INTERNAL');
  } finally {
    await rm(dir, { recursive: true, force: true });
    if (stagedAny && !keepStaged)
      await deletePrefix(getAssetStore(), stagingPrefix(batchId)).catch((e) =>
        getLogger().warn('staged files left for the clean-up job', errorFields(e)),
      );
  }
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return '';
  }
}
