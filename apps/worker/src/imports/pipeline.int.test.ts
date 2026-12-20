import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgBoss } from 'pg-boss';
import {
  createLogger,
  IMPORT_VALIDATE_QUEUE,
  IMPORT_VALIDATE_QUEUE_OPTIONS,
  IMPORT_WRITE_QUEUE,
  IMPORT_WRITE_QUEUE_OPTIONS,
} from '@hsc/runtime';
import { beginCommit, createBatch } from '@/lib/imports/batch';
import { beginRollback } from '@/lib/imports/rollback';
import { admin, file, mcq, prisma, resetWorld, wipe } from '@/lib/imports/test-support';
import {
  createImportValidateProcessor,
  createImportWriteProcessor,
  reconcileImports,
} from './processor';

// The import queues end to end on real pg-boss: web enqueues, the worker validates, commits and rolls back.
// Production queue options, except fast polling so the test does not wait 5 s per hop.
const URL_ = process.env['TEST_DATABASE_URL'] ?? '';
const log = createLogger({ service: 'w', level: 'error', write: () => undefined });
let worker: PgBoss;
let web: PgBoss;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => Promise<boolean>, ms = 30_000) {
  const end = Date.now() + ms;
  while (!(await cond()) && Date.now() < end) await sleep(250);
}
const statusOf = async (id: string) =>
  (await prisma.importBatch.findUniqueOrThrow({ where: { id } })).status;

beforeAll(async () => {
  worker = new PgBoss({ connectionString: URL_, max: 3 });
  await worker.start();
  await worker.createQueue(IMPORT_VALIDATE_QUEUE, IMPORT_VALIDATE_QUEUE_OPTIONS);
  await worker.createQueue(IMPORT_WRITE_QUEUE, IMPORT_WRITE_QUEUE_OPTIONS);
  web = new PgBoss({
    connectionString: URL_,
    max: 2,
    supervise: false,
    schedule: false,
    migrate: false,
  });
  await web.start();
});
afterAll(async () => {
  await worker.stop({ graceful: false });
  await web.stop({ graceful: false });
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetWorld();
  await worker.deleteAllJobs(IMPORT_VALIDATE_QUEUE);
  await worker.deleteAllJobs(IMPORT_WRITE_QUEUE);
});

describe('import queues', () => {
  it('validate, commit and rollback run through pg-boss; commit and rollback share one write queue', async () => {
    await worker.work(
      IMPORT_VALIDATE_QUEUE,
      { batchSize: 1, pollingIntervalSeconds: 0.5 },
      createImportValidateProcessor({ prisma, log }),
    );
    await worker.work(
      IMPORT_WRITE_QUEUE,
      { batchSize: 1, pollingIntervalSeconds: 0.5 },
      createImportWriteProcessor({ prisma, log }),
    );

    const up = await createBatch(prisma, admin, {
      fileName: 'q.json',
      bytes: Buffer.from(JSON.stringify(file([mcq(1), mcq(2)]))),
    });
    if (!up.ok) throw new Error('upload');
    expect(await web.send(IMPORT_VALIDATE_QUEUE, { batchId: up.batchId })).not.toBeNull();
    await until(async () => (await statusOf(up.batchId)) === 'VALIDATED');
    expect(await statusOf(up.batchId)).toBe('VALIDATED');
    expect(await prisma.question.count()).toBe(0);

    expect((await beginCommit(prisma, admin, up.batchId)).ok).toBe(true);
    const job = { kind: 'commit', batchId: up.batchId, requestedById: admin.id };
    expect(await web.send(IMPORT_WRITE_QUEUE, job)).not.toBeNull();
    await until(async () => (await statusOf(up.batchId)) === 'COMMITTED');
    expect(await statusOf(up.batchId)).toBe('COMMITTED');
    expect(await prisma.question.count()).toBe(2);

    expect((await beginRollback(prisma, admin, up.batchId)).ok).toBe(true);
    expect(await web.send(IMPORT_WRITE_QUEUE, { ...job, kind: 'rollback' })).not.toBeNull();
    await until(async () => (await statusOf(up.batchId)) === 'ROLLED_BACK');
    expect(await statusOf(up.batchId)).toBe('ROLLED_BACK');
    expect(await prisma.question.count()).toBe(0);
    await worker.offWork(IMPORT_VALIDATE_QUEUE);
    await worker.offWork(IMPORT_WRITE_QUEUE);
  });

  it('singleton policy: two pollers never run two write jobs at once; both jobs still run', async () => {
    let running = 0;
    let peak = 0;
    const seen: string[] = [];
    const handler = async (jobs: Array<{ id: string; data: unknown }>) => {
      for (const j of jobs) {
        running++;
        peak = Math.max(peak, running);
        await sleep(700);
        seen.push(j.id);
        running--;
      }
    };
    // Two pollers on the same queue, as if two workers were running.
    await worker.work(IMPORT_WRITE_QUEUE, { batchSize: 1, pollingIntervalSeconds: 0.5 }, handler);
    await worker.work(IMPORT_WRITE_QUEUE, { batchSize: 1, pollingIntervalSeconds: 0.5 }, handler);
    const job = {
      kind: 'commit',
      batchId: '00000000-0000-7000-8000-000000000001',
      requestedById: admin.id,
    };
    expect(await web.send(IMPORT_WRITE_QUEUE, job)).not.toBeNull();
    expect(await web.send(IMPORT_WRITE_QUEUE, { ...job, kind: 'rollback' })).not.toBeNull(); // queued, not rejected
    await until(async () => seen.length === 2);
    expect(seen).toHaveLength(2);
    expect(peak).toBe(1);
    await worker.offWork(IMPORT_WRITE_QUEUE);
  });

  it('a stale batch is re-queued after a crash, a fresh one is left alone', async () => {
    const mk = async (name: string, status: 'VALIDATING' | 'COMMITTING', ageMin: number) => {
      const r = await createBatch(prisma, admin, {
        fileName: name,
        bytes: Buffer.from(JSON.stringify(file([mcq(ageMin)]))),
      });
      if (!r.ok) throw new Error('upload');
      await prisma.$executeRaw`UPDATE "ImportBatch" SET status = ${status}::"ImportBatchStatus", "updatedAt" = now() - make_interval(mins => ${ageMin}) WHERE id = ${r.batchId}::uuid`;
      return r.batchId;
    };
    const stale = await mk('stale.json', 'VALIDATING', 30);
    const fresh = await mk('fresh.json', 'VALIDATING', 0);
    const sent: string[] = [];
    await reconcileImports({
      prisma,
      log,
      staleMinutes: 10,
      sendValidate: async (id) => void sent.push(`v:${id}`),
      sendCommit: async (id) => void sent.push(`c:${id}`),
    });
    expect(sent).toEqual([`v:${stale}`]);
    expect(sent.join()).not.toContain(fresh);
  });
});
