import type { PrismaClient } from '@hsc/db';
import {
  errorFields,
  importValidateJobSchema,
  importWriteJobSchema,
  type Logger,
} from '@hsc/runtime';
import { runCommit, runValidation } from '@/lib/imports/batch';
import { runRollback } from '@/lib/imports/rollback';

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

export function createImportWriteProcessor(cfg: { prisma: PrismaClient; log: Logger }) {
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
  const stale = await cfg.prisma.importBatch.findMany({
    where: { status: { in: ['VALIDATING', 'COMMITTING'] }, updatedAt: { lt: cutoff } },
    select: { id: true, status: true, createdById: true },
    take: 10,
  });
  for (const b of stale) {
    cfg.log.warn('re-queueing stale import', { batchId: b.id, status: b.status });
    if (b.status === 'VALIDATING') await cfg.sendValidate(b.id);
    else await cfg.sendCommit(b.id, b.createdById);
  }
}
