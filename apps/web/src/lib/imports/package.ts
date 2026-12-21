import { createHash } from 'node:crypto';
import path from 'node:path';
import yauzl from 'yauzl';
import { z } from 'zod';
import { stagingKey, type AssetStore, type StagedAsset } from './asset-store';

export type { StagedAsset };

// ZIP import package (QUESTION_DATA_FORMAT §1): records.json + manifest.json + assets/…. Streams entry by entry,
// counts the bytes that actually come out (never trusts the declared size: zip bombs), and checks every file
// against manifest.json before anything is stored. Nothing is extracted to disk by its archive name.

export const RECORDS_MAX_BYTES = 20 * 1024 * 1024;
export const ASSETS_MAX_BYTES = 200 * 1024 * 1024;
export const ASSET_MAX_BYTES = 2 * 1024 * 1024;
/** Upload cap for a whole package (records + assets, compressed or not). */
export const PACKAGE_MAX_BYTES = RECORDS_MAX_BYTES + ASSETS_MAX_BYTES + 4 * 1024 * 1024;
const ORIGINAL_DIR = 'assets/original/';
const MANIFEST_MAX_BYTES = 2 * 1024 * 1024;
const MAX_ENTRIES = 6000;

export type PackageErrorCode =
  | 'PACKAGE_INVALID'
  | 'RECORDS_MISSING'
  | 'MANIFEST_MISSING'
  | 'ASSET_HASH_MISMATCH'
  | 'ASSET_TOO_LARGE'
  | 'PACKAGE_TOO_LARGE';

export class PackageError extends Error {
  constructor(
    readonly code: PackageErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const manifestSchema = z.object({
  files: z.array(
    z.object({
      path: z.string().min(1),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      bytes: z.number().int().nonnegative(),
      width: z.number().int().positive().nullish(),
      height: z.number().int().positive().nullish(),
    }),
  ),
});

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/** Archive names we accept: relative, forward slashes, no `..`. */
function cleanName(name: string): string | null {
  if (name.includes('\\') || name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return null;
  const parts = name.split('/');
  if (parts.some((p) => p === '..' || p === '')) return null;
  return parts.join('/');
}

function openZip(file: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) =>
    yauzl.open(file, { lazyEntries: true, autoClose: true, strictFileNames: true }, (err, zf) =>
      err ? reject(new PackageError('PACKAGE_INVALID', 'not a valid ZIP file')) : resolve(zf),
    ),
  );
}

/** Reads at most `max` bytes of one entry; more than that is an error, whatever the header says. */
function readEntry(
  zf: yauzl.ZipFile,
  entry: yauzl.Entry,
  max: number,
  tooBig: PackageError,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (entry.uncompressedSize > max) return reject(tooBig);
    zf.openReadStream(entry, (err, stream) => {
      if (err || !stream) return reject(new PackageError('PACKAGE_INVALID', 'unreadable entry'));
      const chunks: Buffer[] = [];
      let n = 0;
      stream.on('data', (c: Buffer) => {
        n += c.length;
        if (n > max) {
          stream.destroy();
          reject(tooBig);
          return;
        }
        chunks.push(c);
      });
      stream.on('error', () => reject(new PackageError('PACKAGE_INVALID', 'unreadable entry')));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
  });
}

/** Visits every file entry in order (lazy: one at a time). */
async function walk(
  file: string,
  visit: (zf: yauzl.ZipFile, e: yauzl.Entry, name: string) => Promise<void>,
): Promise<void> {
  const zf = await openZip(file);
  let count = 0;
  await new Promise<void>((resolve, reject) => {
    zf.on('error', () => reject(new PackageError('PACKAGE_INVALID', 'corrupt ZIP file')));
    zf.on('end', () => resolve());
    zf.on('entry', (e: yauzl.Entry) => {
      if (++count > MAX_ENTRIES)
        return reject(new PackageError('PACKAGE_INVALID', 'too many files in the ZIP'));
      if (e.fileName.endsWith('/')) return zf.readEntry();
      const name = cleanName(e.fileName);
      if (!name) return reject(new PackageError('PACKAGE_INVALID', 'unsafe file name in the ZIP'));
      visit(zf, e, name).then(
        () => zf.readEntry(),
        (err: unknown) => {
          zf.close();
          reject(err);
        },
      );
    });
    zf.readEntry();
  });
}

export interface ReadPackage {
  recordsJson: Buffer;
  assets: StagedAsset[];
}

/** Read, verify and stage a ZIP package from a file on disk. Throws PackageError. */
export async function readPackage(
  zipPath: string,
  store: AssetStore,
  batchId: string,
): Promise<ReadPackage> {
  let records: Buffer | null = null;
  let manifestRaw: Buffer | null = null;
  // Pass 1: the two JSON files (assets may come before them in the archive).
  await walk(zipPath, async (zf, e, name) => {
    if (name === 'records.json')
      records = await readEntry(
        zf,
        e,
        RECORDS_MAX_BYTES,
        new PackageError('PACKAGE_TOO_LARGE', 'records.json is bigger than 20 MB'),
      );
    else if (name === 'manifest.json')
      manifestRaw = await readEntry(
        zf,
        e,
        MANIFEST_MAX_BYTES,
        new PackageError('PACKAGE_INVALID', 'manifest.json is too big'),
      );
  });
  if (!records) throw new PackageError('RECORDS_MISSING', 'records.json is not in the ZIP');

  const hasAssetFiles = await anyAsset(zipPath);
  if (!manifestRaw) {
    if (hasAssetFiles)
      throw new PackageError('MANIFEST_MISSING', 'manifest.json is not in the ZIP');
    return { recordsJson: records, assets: [] };
  }
  let manifest: z.infer<typeof manifestSchema>;
  try {
    manifest = manifestSchema.parse(JSON.parse((manifestRaw as Buffer).toString('utf8')));
  } catch {
    throw new PackageError('PACKAGE_INVALID', 'manifest.json is not valid');
  }
  const wanted = new Map<string, (typeof manifest.files)[number]>();
  for (const f of manifest.files) {
    const n = cleanName(f.path);
    if (!n || wanted.has(n))
      throw new PackageError('PACKAGE_INVALID', 'manifest.json lists a bad or repeated path');
    wanted.set(n, f);
  }

  // Pass 2: every asset, hashed as it streams out, compared with the manifest, then stored by hash.
  const staged: StagedAsset[] = [];
  const seen = new Set<string>();
  let total = 0;
  await walk(zipPath, async (zf, e, name) => {
    if (!name.startsWith('assets/')) return;
    const listed = wanted.get(name);
    if (!listed)
      throw new PackageError('ASSET_HASH_MISMATCH', `${name} is not listed in manifest.json`);
    const bytes = await readEntry(
      zf,
      e,
      ASSET_MAX_BYTES,
      new PackageError('ASSET_TOO_LARGE', `${name} is bigger than 2 MB`),
    );
    total += bytes.length;
    if (total > ASSETS_MAX_BYTES)
      throw new PackageError('PACKAGE_TOO_LARGE', 'the assets add up to more than 200 MB');
    const sha = createHash('sha256').update(bytes).digest('hex');
    if (sha !== listed.sha256 || bytes.length !== listed.bytes)
      throw new PackageError('ASSET_HASH_MISMATCH', `${name} does not match manifest.json`);
    const ext = path.extname(name).slice(1).toLowerCase();
    const mimeType = MIME[ext];
    if (!mimeType)
      throw new PackageError('PACKAGE_INVALID', `${name} is not an image type we accept`);
    const key = stagingKey(batchId, sha, ext);
    await store.put(key, bytes);
    seen.add(name);
    staged.push({
      sha256: sha,
      path: name,
      bytes: bytes.length,
      mimeType,
      ext,
      key,
      widthPx: listed.width ?? null,
      heightPx: listed.height ?? null,
    });
  });
  for (const n of wanted.keys())
    if (n.startsWith('assets/') && !seen.has(n))
      throw new PackageError('ASSET_HASH_MISMATCH', `${n} is listed in manifest.json but missing`);
  // Identical bytes can appear as an original and as a web file: then the web file wins.
  const webShas = new Set(
    staged.filter((s) => !s.path.startsWith(ORIGINAL_DIR)).map((s) => s.sha256),
  );
  for (const s of staged) s.original = !webShas.has(s.sha256);
  return { recordsJson: records, assets: staged };
}

async function anyAsset(zipPath: string): Promise<boolean> {
  let found = false;
  await walk(zipPath, async (_zf, _e, name) => {
    if (name.startsWith('assets/')) found = true;
  });
  return found;
}

/**
 * Turn `asset:file:<path>` (in text) and `file:<path>` (in `assets[].ref`) into the sha256 form the rest of the
 * pipeline understands. Unknown paths are left as written, so they surface as ASSET_MISSING on their row.
 */
export function rewriteFileRefs(doc: unknown, assets: readonly StagedAsset[]): unknown {
  const bySha = new Map(assets.map((a) => [a.path, a.sha256]));
  const lookup = (p: string) => bySha.get(p.replace(/^\.\//, ''));
  const walkValue = (v: unknown): unknown => {
    if (typeof v === 'string') {
      const m = /^file:(.+)$/.exec(v);
      if (m?.[1] !== undefined) {
        const sha = lookup(m[1]);
        return sha ? `sha256:${sha}` : v;
      }
      return v.replace(/asset:file:([^)\s"]+)/g, (whole, p: string) => {
        const sha = lookup(p);
        return sha ? `asset:sha256:${sha}` : whole;
      });
    }
    if (Array.isArray(v)) return v.map(walkValue);
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walkValue(x)]));
    return v;
  };
  return walkValue(doc);
}
