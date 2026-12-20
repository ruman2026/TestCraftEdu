import { z } from 'zod';

/**
 * Import queues (PRD E.8, M.7). The worker owns the queues; web only enqueues, after its own admission check
 * (max 3 validations waiting: pg-boss only warns, it never rejects on size).
 */
export const IMPORT_VALIDATE_QUEUE = 'import-validate';
/** Commit AND rollback jobs share this queue: one write job at a time (policy `singleton`). */
export const IMPORT_WRITE_QUEUE = 'import-write';
export const IMPORT_MAX_QUEUED_VALIDATIONS = 3;

export const IMPORT_VALIDATE_QUEUE_OPTIONS = {
  policy: 'standard',
  // The dry run is re-runnable, so one retry is safe.
  retryLimit: 1,
  retryDelay: 30,
  retentionSeconds: 60 * 60,
  deleteAfterSeconds: 24 * 60 * 60,
  expireInSeconds: 30 * 60,
  warningQueueSize: 10,
} as const;

export const IMPORT_WRITE_QUEUE_OPTIONS = {
  policy: 'singleton',
  // A commit resumes from the rows without `committedAt`, so a retry never repeats finished work.
  retryLimit: 1,
  retryDelay: 60,
  retentionSeconds: 60 * 60,
  deleteAfterSeconds: 24 * 60 * 60,
  expireInSeconds: 60 * 60,
  warningQueueSize: 5,
} as const;

export const importValidateJobSchema = z.object({ batchId: z.uuid() }).strict();
export type ImportValidateJob = z.infer<typeof importValidateJobSchema>;

export const importWriteJobSchema = z
  .object({ kind: z.enum(['commit', 'rollback']), batchId: z.uuid() })
  .strict();
export type ImportWriteJob = z.infer<typeof importWriteJobSchema>;
