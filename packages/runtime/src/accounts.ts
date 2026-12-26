/**
 * Nightly anonymisation of deleted accounts (PRD C.1, OV-20; P2-S10a): pg-boss cron at 03:30 Asia/Dhaka. A student who
 * asks to delete the account is marked `DELETED` at once (no sign-in); thirty days later this job scrubs the personal data
 * and keeps the payment and audit rows with the user reference anonymised. Policy `singleton`, so a slow run never overlaps
 * the next. Idempotent (`anonymizedAt` marks done rows), so no retry is needed: tomorrow's run picks up what tonight missed.
 */
export const ACCOUNT_ANONYMIZE_QUEUE = 'account-anonymize';
export const ACCOUNT_ANONYMIZE_CRON = '30 3 * * *';
export const ACCOUNT_ANONYMIZE_TZ = 'Asia/Dhaka';
/** PRD C.1: personal data is removed or anonymised within 30 days of the request. */
export const ACCOUNT_RETENTION_DAYS = 30;

export const ACCOUNT_ANONYMIZE_QUEUE_OPTIONS = {
  policy: 'singleton',
  retryLimit: 0,
  retentionSeconds: 6 * 60 * 60,
  deleteAfterSeconds: 14 * 24 * 60 * 60,
  // At most a few hundred accounts per run, a handful of small statements each: minutes, not an hour.
  expireInSeconds: 30 * 60,
  warningQueueSize: 2,
} as const;
