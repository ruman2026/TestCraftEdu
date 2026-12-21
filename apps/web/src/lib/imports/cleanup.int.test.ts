import { mkdir, mkdtemp, rm, utimes } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { uuidv7 } from '@hsc/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFsAssetStore, libraryKey, stagingKey, type AssetStore } from './asset-store';
import { cleanupAssets, sweepUploadTmp } from './cleanup';
import { admin, prisma, resetWorld, wipe } from './test-support';

let dir: string;
let store: AssetStore;
beforeEach(async () => {
  await resetWorld();
  dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-clean-'));
  store = createFsAssetStore(dir);
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

const DAY = 24 * 60 * 60_000;
const now = new Date();
const later = (ms: number) => new Date(now.getTime() + ms);
const sha = (n: number) => n.toString(16).padStart(64, '0');
const bytes = new Uint8Array([1]);

async function batch(
  status: 'VALIDATED' | 'DISCARDED' | 'FAILED' | 'ROLLED_BACK' | 'COMMITTED' | 'PARTIAL',
  committedAt: Date | null = null,
) {
  const id = uuidv7();
  await prisma.importBatch.create({
    data: {
      id,
      fileName: 'x.zip',
      fileSha256: sha(0),
      schemaVersion: '1.0',
      mode: 'CREATE_ONLY',
      status,
      committedAt,
      createdById: admin.id,
    },
  });
  const key = stagingKey(id, sha(1), 'png');
  await store.put(key, bytes);
  return key;
}

describe('asset clean-up (PRD M.7)', () => {
  it('removes staged files of dead batches, and of committed ones after 30 days', async () => {
    const discarded = await batch('DISCARDED');
    const failed = await batch('FAILED');
    const rolledBack = await batch('ROLLED_BACK');
    const waiting = await batch('VALIDATED');
    const fresh = await batch('COMMITTED', now);
    const old = await batch('PARTIAL', later(-31 * DAY));
    const unknown = stagingKey(uuidv7(), sha(2), 'png');
    await store.put(unknown, bytes);

    expect((await cleanupAssets(prisma, store, now)).staging).toBe(4);
    for (const k of [discarded, failed, rolledBack, old]) expect(await store.has(k)).toBe(false);
    for (const k of [waiting, fresh, unknown]) expect(await store.has(k)).toBe(true);

    await cleanupAssets(prisma, store, later(2 * DAY));
    expect(await store.has(unknown)).toBe(false); // no batch after a day: a dead upload
    expect(await store.has(waiting)).toBe(true);
  });

  it('removes library files without a row once they are a day old, and never one with a row', async () => {
    const used = libraryKey({ sha256: sha(3), ext: 'png' });
    const orphan = libraryKey({ sha256: sha(4), ext: 'png' });
    const archived = libraryKey({ sha256: sha(5), ext: 'png', original: true });
    for (const k of [used, orphan, archived]) await store.put(k, bytes);
    await prisma.mediaAsset.create({
      data: {
        id: uuidv7(),
        r2Key: used,
        sha256: sha(3),
        mimeType: 'image/png',
        bytes: 1,
        createdById: admin.id,
      },
    });

    expect((await cleanupAssets(prisma, store, now)).orphans).toBe(0); // too young
    expect((await cleanupAssets(prisma, store, later(2 * DAY))).orphans).toBe(2);
    expect(await store.has(used)).toBe(true);
    expect(await store.has(orphan)).toBe(false);
    expect(await store.has(archived)).toBe(false);
  });

  it('sweeps old upload temp directories and nothing else', async () => {
    const stale = path.join(dir, 'hsc-import-old');
    const live = path.join(dir, 'hsc-import-new');
    const other = path.join(dir, 'something-else');
    for (const d of [stale, live, other]) await mkdir(d);
    const past = later(-DAY);
    await utimes(stale, past, past);
    await utimes(other, past, past);
    await sweepUploadTmp(dir);
    await expect(utimes(stale, past, past)).rejects.toThrow();
    await expect(utimes(live, now, now)).resolves.toBeUndefined();
    await expect(utimes(other, past, past)).resolves.toBeUndefined();
    await rm(dir, { recursive: true, force: true });
  });
});
