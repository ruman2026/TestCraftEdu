import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '@hsc/db';
import type { Logger } from '@hsc/runtime';
import { admin, mcq, prisma, resetWorld, wipe } from '@/lib/imports/test-support';
import { createBatch } from '@/lib/imports/batch';
import { MAX_REQUEUES, reconcileImports } from './processor';

const log = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
} as unknown as Logger;

async function stuckBatch(): Promise<string> {
  const doc = { schemaVersion: '1.0', mode: 'CREATE_ONLY', records: [mcq(1)] };
  const r = await createBatch(prisma, admin, {
    fileName: 'stuck.json',
    bytes: Buffer.from(JSON.stringify(doc)),
  });
  if (!r.ok) throw new Error(r.error);
  return r.batchId;
}

beforeEach(async () => {
  await resetWorld();
  await prisma.systemHealth.deleteMany({ where: { key: { startsWith: 'import.requeue.' } } });
});
afterAll(async () => {
  await wipe();
  await prisma.systemHealth.deleteMany({ where: { key: { startsWith: 'import.requeue.' } } });
  await prisma.$disconnect();
});

describe('reconcileImports', () => {
  it('stops re-queueing a batch that keeps killing the worker, and fails it', async () => {
    const batchId = await stuckBatch();
    let sent = 0;
    const reconcile = () =>
      reconcileImports({
        prisma,
        log,
        staleMinutes: -1, // everything in flight counts as stale
        sendValidate: () => Promise.resolve(void sent++),
        sendCommit: () => Promise.resolve(uuidv7()),
      });
    for (let i = 0; i < MAX_REQUEUES + 3; i++) await reconcile();
    expect(sent).toBe(MAX_REQUEUES);
    const batch = await prisma.importBatch.findUniqueOrThrow({ where: { id: batchId } });
    expect(batch.status).toBe('FAILED');
    expect(batch.counts).toMatchObject({ fileMessages: [{ code: 'COMMIT_FAILED' }] });
  });
});
