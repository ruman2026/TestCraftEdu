import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import type { PrismaClient } from '@hsc/db';
import { ORIGINALS_PREFIX, type AssetStore, type StoredObject } from './asset-store';

// Disk and bucket hygiene for import files (PRD M.7). Runs in the worker; pages of 1,000 keys, nothing
// held beyond the current page.

/** Committed uploads keep their staged files this long (PRD M.7). */
export const COMMITTED_KEEP_DAYS = 30;
/** Files with no database row are left alone, and not reported, for this long. */
export const ORPHAN_MIN_AGE_MS = 24 * 60 * 60_000;
const UPLOAD_TMP_MAX_AGE_MS = 6 * 60 * 60_000;

export async function deletePrefix(store: AssetStore, prefix: string): Promise<number> {
  let n = 0;
  for await (const page of store.list(prefix)) {
    for (const o of page) await store.delete(o.key);
    n += page.length;
  }
  return n;
}

/** Upload temp directories left by a crashed request. Only `web` sees IMPORT_TMP_DIR, so it sweeps its own. */
export async function sweepUploadTmp(root: string, now = Date.now()): Promise<void> {
  const names = await readdir(root).catch(() => []);
  for (const name of names) {
    if (!name.startsWith('hsc-import-')) continue;
    const full = path.join(root, name);
    const info = await stat(full).catch(() => null);
    if (info && now - info.mtimeMs > UPLOAD_TMP_MAX_AGE_MS)
      await rm(full, { recursive: true, force: true }).catch(() => undefined);
  }
}

const BATCH_ID = /^imports\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//;

async function cleanStaging(prisma: PrismaClient, store: AssetStore, now: Date): Promise<number> {
  let deleted = 0;
  const committedBefore = now.getTime() - COMMITTED_KEEP_DAYS * 24 * 60 * 60_000;
  for await (const page of store.list('imports/')) {
    const byBatch = new Map<string, StoredObject[]>();
    for (const o of page) {
      const id = BATCH_ID.exec(o.key)?.[1];
      if (!id) continue;
      const list = byBatch.get(id);
      if (list) list.push(o);
      else byBatch.set(id, [o]);
    }
    const batches = await prisma.importBatch.findMany({
      where: { id: { in: [...byBatch.keys()] } },
      select: { id: true, status: true, committedAt: true },
    });
    const known = new Map(batches.map((b) => [b.id, b]));
    for (const [id, objects] of byBatch) {
      const b = known.get(id);
      const over =
        b &&
        (b.status === 'DISCARDED' ||
          b.status === 'FAILED' ||
          b.status === 'ROLLED_BACK' ||
          ((b.status === 'COMMITTED' || b.status === 'PARTIAL') &&
            b.committedAt !== null &&
            b.committedAt.getTime() < committedBefore));
      for (const o of objects) {
        // No batch: an upload that died between staging and createBatch.
        if (b ? !over : now.getTime() - o.modifiedAt.getTime() < ORPHAN_MIN_AGE_MS) continue;
        await store.delete(o.key);
        deleted++;
      }
    }
  }
  return deleted;
}

/**
 * Library files with no MediaAsset row are COUNTED, never deleted. This app cannot create one (the row is
 * written before the file and rows are never removed), so such a file belongs to something else sharing the
 * store: another database, a restore to an earlier point. Deleting it could break image URLs that are
 * already written into immutable version HTML.
 */
async function countOrphans(
  prisma: PrismaClient,
  store: AssetStore,
  prefix: string,
  now: Date,
): Promise<number> {
  let found = 0;
  for await (const page of store.list(prefix)) {
    const old = page.filter((o) => now.getTime() - o.modifiedAt.getTime() >= ORPHAN_MIN_AGE_MS);
    if (old.length === 0) continue;
    const rows = await prisma.mediaAsset.findMany({
      where: { r2Key: { in: old.map((o) => o.key) } },
      select: { r2Key: true },
    });
    found += old.length - rows.length;
  }
  return found;
}

export async function cleanupAssets(
  prisma: PrismaClient,
  store: AssetStore,
  now = new Date(),
): Promise<{ stagingDeleted: number; orphansFound: number }> {
  const stagingDeleted = await cleanStaging(prisma, store, now);
  let orphansFound = 0;
  for (const prefix of ['media/', ORIGINALS_PREFIX])
    orphansFound += await countOrphans(prisma, store, prefix, now);
  return { stagingDeleted, orphansFound };
}
