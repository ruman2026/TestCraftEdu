/**
 * Weekly near-duplicate scan (PRD J.7): pg-boss cron on Sunday 04:00 Asia/Dhaka. Policy `singleton`, so a slow run never
 * overlaps the next. The scan only files pairs (DuplicatePair rows, ON CONFLICT DO NOTHING); it never merges, and a
 * pair an editor dismissed is never filed again. Idempotent, so no retry is needed.
 */
export const DUPLICATE_SCAN_QUEUE = 'duplicate-scan';
export const DUPLICATE_SCAN_CRON = '0 4 * * 0';
export const DUPLICATE_SCAN_TZ = 'Asia/Dhaka';

export const DUPLICATE_SCAN_QUEUE_OPTIONS = {
  policy: 'singleton',
  retryLimit: 0,
  retentionSeconds: 6 * 60 * 60,
  deleteAfterSeconds: 14 * 24 * 60 * 60,
  // At most 2,000 new questions per run, three trigram lookups each: minutes, not an hour.
  expireInSeconds: 30 * 60,
  warningQueueSize: 2,
} as const;
