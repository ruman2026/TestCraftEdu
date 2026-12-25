/**
 * Nightly QuestionSearch reconciliation (PRD D.3.7): pg-boss cron at 03:00 Asia/Dhaka. Policy `singleton`, so a slow
 * run never overlaps the next. The job is idempotent; no retry is needed (tomorrow's run repairs what tonight's missed).
 */
export const SEARCH_RECONCILE_QUEUE = 'search-reconcile';
export const SEARCH_RECONCILE_CRON = '0 3 * * *';
export const SEARCH_RECONCILE_TZ = 'Asia/Dhaka';

export const SEARCH_RECONCILE_QUEUE_OPTIONS = {
  policy: 'singleton',
  retryLimit: 0,
  retentionSeconds: 6 * 60 * 60,
  deleteAfterSeconds: 7 * 24 * 60 * 60,
  // 50,000 questions at a few ms each: well under an hour.
  expireInSeconds: 60 * 60,
  warningQueueSize: 2,
} as const;
