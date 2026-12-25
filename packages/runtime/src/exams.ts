/**
 * Exam deadline sweeper (PRD G.8): every 60 seconds, auto-submit IN_PROGRESS attempts past deadline + grace and finalize
 * unranked late-sync windows. Policy `singleton` so a slow run never overlaps the next; the job is idempotent, so a missed
 * minute is simply caught by the next one (retryLimit 0). The queue holds at most one waiting job.
 */
export const EXAM_SWEEP_QUEUE = 'exam-sweep';
export const EXAM_SWEEP_CRON = '* * * * *';

export const EXAM_SWEEP_QUEUE_OPTIONS = {
  policy: 'singleton',
  retryLimit: 0,
  retentionSeconds: 60 * 60,
  deleteAfterSeconds: 24 * 60 * 60,
  // 100 attempts a pass at a few hundred ms each; well inside a minute, with headroom for a backlog.
  expireInSeconds: 5 * 60,
  warningQueueSize: 3,
} as const;

/** PRD D.6: AttemptEvent rows are kept 180 days, then deleted by this job (hourly). */
export const ATTEMPT_EVENT_RETENTION_DAYS = 180;
