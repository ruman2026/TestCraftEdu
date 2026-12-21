import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Logger } from '@hsc/runtime';
import { admin, mcq, prisma, resetWorld, wipe } from '@/lib/imports/test-support';
import { beginCommit, createBatch, runValidation } from '@/lib/imports/batch';
import { MAX_REQUEUES, REQUEUE_KEY, reconcileImports } from './processor';

const log = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
} as unknown as Logger;

async function stuckBatch(records = 1): Promise<string> {
  const doc = {
    schemaVersion: '1.0',
    mode: 'CREATE_ONLY',
    records: Array.from({ length: records }, (_, i) => mcq(i + 1)),
  };
  const r = await createBatch(prisma, admin, {
    fileName: 'stuck.json',
    bytes: Buffer.from(JSON.stringify(doc)),
  });
  if (!r.ok) throw new Error(r.error);
  return r.batchId;
}

let sent = 0;
const reconcile = async (times: number) => {
  for (let i = 0; i < times; i++)
    await reconcileImports({
      prisma,
      log,
      staleMinutes: -1, // everything in flight counts as stale
      sendValidate: () => Promise.resolve(void sent++),
      sendCommit: () => Promise.resolve(void sent++),
    });
};
const batchOf = (id: string) => prisma.importBatch.findUniqueOrThrow({ where: { id } });
const counters = () =>
  prisma.systemHealth.findMany({ where: { key: { startsWith: REQUEUE_KEY } } });

/** A commit that saved `saved` rows before the worker died. */
async function save(batchId: string, rowIndex: number) {
  await prisma.importRow.update({
    where: { batchId_rowIndex: { batchId, rowIndex } },
    data: { committedAt: new Date() },
  });
}
async function committing(records: number): Promise<string> {
  const batchId = await stuckBatch(records);
  await runValidation(prisma, batchId);
  const r = await beginCommit(prisma, admin, batchId);
  if (!r.ok) throw new Error(r.error);
  return batchId;
}

beforeEach(async () => {
  sent = 0;
  await resetWorld();
  await prisma.systemHealth.deleteMany({ where: { key: { startsWith: REQUEUE_KEY } } });
});
afterAll(async () => {
  await wipe();
  await prisma.systemHealth.deleteMany({ where: { key: { startsWith: REQUEUE_KEY } } });
  await prisma.$disconnect();
});

describe('reconcileImports', () => {
  it('stops re-queueing a validation that keeps killing the worker, and fails it', async () => {
    const batchId = await stuckBatch();
    await reconcile(MAX_REQUEUES + 3);
    expect(sent).toBe(MAX_REQUEUES);
    const batch = await batchOf(batchId);
    expect(batch.status).toBe('FAILED');
    expect(batch.counts).toMatchObject({ fileMessages: [{ code: 'COMMIT_FAILED' }] });
    expect(await counters()).toEqual([]);
  });

  it('marks the unsaved rows of an abandoned commit and offers only those for re-upload', async () => {
    const batchId = await committing(3);
    await save(batchId, 0);
    await reconcile(MAX_REQUEUES + 1);
    const batch = await batchOf(batchId);
    expect(batch.status).toBe('PARTIAL');
    expect(batch.counts).toMatchObject({ total: 3, errors: 2, processed: 3 });
    const rows = await prisma.importRow.findMany({
      where: { batchId },
      orderBy: { rowIndex: 'asc' },
      select: { action: true },
    });
    expect(rows.map((r) => r.action)).toEqual(['CREATE', 'ERROR', 'ERROR']);
    const payload = await prisma.importPayload.findUniqueOrThrow({ where: { batchId } });
    const file = JSON.parse(Buffer.from(payload.json).toString('utf8')) as {
      records: Array<{ importKey: string }>;
    };
    expect(file.records.map((r) => r.importKey)).toEqual([mcq(2).importKey, mcq(3).importKey]);
  });

  it('starts counting again whenever a commit has saved another row', async () => {
    const batchId = await committing(3);
    await reconcile(MAX_REQUEUES);
    await save(batchId, 0);
    await reconcile(MAX_REQUEUES);
    await save(batchId, 1);
    await reconcile(MAX_REQUEUES);
    expect((await batchOf(batchId)).status).toBe('COMMITTING');
    expect(sent).toBe(MAX_REQUEUES * 3);
  });
});
