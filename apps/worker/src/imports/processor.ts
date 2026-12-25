import type { PrismaClient } from '@hsc/db';
import {
  errorFields,
  importValidateJobSchema,
  importWriteJobSchema,
  type Logger,
} from '@hsc/runtime';
import { abandonBatch, runCommit, runValidation } from '@/lib/imports/batch';
import { runRollback } from '@/lib/imports/rollback';
import type { Revalidate } from '../revalidate/notify';

export interface QueuedJob {
  id: string;
  data: unknown;
}

/**
 * pg-boss handlers for the import queues (PRD E.8). Payloads are Zod-validated; a bad payload is dropped, a
 * thrown error makes pg-boss retry (the dry run is re-runnable and a commit resumes from the rows without
 * `committedAt`, so a retry never repeats finished work). Never logs file contents or question text.
 */
export function createImportValidateProcessor(cfg: { prisma: PrismaClient; log: Logger }) {
  return async function process(jobs: QueuedJob[]): Promise<void> {
    for (const job of jobs) {
      const p = importValidateJobSchema.safeParse(job.data);
      if (!p.success) {
        cfg.log.error('import validate job dropped: invalid payload', { jobId: job.id });
        continue;
      }
      const started = Date.now();
      try {
        await runValidation(cfg.prisma, p.data.batchId);
        cfg.log.info('import validated', { batchId: p.data.batchId, ms: Date.now() - started });
      } catch (err) {
        cfg.log.error('import validation failed', { batchId: p.data.batchId, ...errorFields(err) });
        throw err;
      }
    }
  };
}

/**
 * A finished commit or rollback changes which questions are public, so it ends with the on-demand ISR revalidation
 * hook (PRD K.7). `revalidate` is best effort and never throws.
 */
export function createImportWriteProcessor(cfg: {
  prisma: PrismaClient;
  log: Logger;
  revalidate?: Revalidate;
}) {
  return async function process(jobs: QueuedJob[]): Promise<void> {
    for (const job of jobs) {
      const p = importWriteJobSchema.safeParse(job.data);
      if (!p.success) {
        cfg.log.error('import write job dropped: invalid payload', { jobId: job.id });
        continue;
      }
      const { kind, batchId, requestedById } = p.data;
      const started = Date.now();
      try {
        if (kind === 'commit') await runCommit(cfg.prisma, batchId);
        else await runRollback(cfg.prisma, batchId, requestedById);
        cfg.log.info(`import ${kind} finished`, { batchId, ms: Date.now() - started });
        if (cfg.revalidate && (await cfg.revalidate({ scope: 'all' })))
          cfg.log.info('public pages revalidated', { batchId });
      } catch (err) {
        cfg.log.error(`import ${kind} failed`, { batchId, ...errorFields(err) });
        throw err;
      }
    }
  };
}

/** Minutes a batch may sit in VALIDATING/COMMITTING without any update before it is re-queued. */
export const STALE_MINUTES_AT_START = 2;
export const STALE_MINUTES_PERIODIC = 10;

/** Re-queues without progress before a batch is abandoned. */
export const MAX_REQUEUES = 3;
export const REQUEUE_KEY = 'import.requeue.';

/**
 * A job that kills the worker (out of memory) is re-queued at every restart, which would restart the
 * worker for ever and stop email and alerts with it. Counts the re-queues of one phase that saved no
 * further row (in SystemHealth, which survives the crash) and ends the batch after too many.
 */
async function giveUp(prisma: PrismaClient, batchId: string, status: string): Promise<boolean> {
  const key = `${REQUEUE_KEY}${batchId}.${status}`;
  const done = await prisma.importRow.count({ where: { batchId, committedAt: { not: null } } });
  const row = await prisma.systemHealth.findUnique({ where: { key }, select: { detail: true } });
  const last = row?.detail as { requeues: number; done: number } | null | undefined;
  const requeues = last && last.done === done ? last.requeues + 1 : 1;
  if (requeues > MAX_REQUEUES) {
    await abandonBatch(prisma, batchId);
    await prisma.systemHealth.deleteMany({ where: { key } });
    return true;
  }
  const detail = { requeues, done };
  await prisma.systemHealth.upsert({
    where: { key },
    create: { key, lastSeenAt: new Date(), detail },
    update: { lastSeenAt: new Date(), detail },
  });
  return false;
}

/**
 * Crash recovery: a worker that died mid-job leaves a batch in VALIDATING or COMMITTING with no live job.
 * Re-queueing is safe: validation is re-runnable and a commit skips rows that already have `committedAt`.
 * `send` returns null when the queue already holds that job, so this never queues twice.
 */
export async function reconcileImports(cfg: {
  prisma: PrismaClient;
  log: Logger;
  staleMinutes: number;
  sendValidate: (batchId: string) => Promise<unknown>;
  sendCommit: (batchId: string, requestedById: string) => Promise<unknown>;
}): Promise<void> {
  const cutoff = new Date(Date.now() - cfg.staleMinutes * 60_000);
  // Counters of batches that went on to finish.
  await cfg.prisma.systemHealth.deleteMany({
    where: {
      key: { startsWith: REQUEUE_KEY },
      lastSeenAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60_000) },
    },
  });
  const stale = await cfg.prisma.importBatch.findMany({
    where: { status: { in: ['VALIDATING', 'COMMITTING'] }, updatedAt: { lt: cutoff } },
    select: { id: true, status: true, createdById: true },
    take: 10,
  });
  for (const b of stale) {
    if (await giveUp(cfg.prisma, b.id, b.status)) {
      cfg.log.error('import abandoned after repeated crashes', { batchId: b.id, status: b.status });
      continue;
    }
    cfg.log.warn('re-queueing stale import', { batchId: b.id, status: b.status });
    if (b.status === 'VALIDATING') await cfg.sendValidate(b.id);
    else await cfg.sendCommit(b.id, b.createdById);
  }
}
