import { PgBoss } from 'pg-boss';
import { createPrismaClient, touchSystemHealth, WORKER_HEARTBEAT_KEY } from '@hsc/db';
import {
  ACCOUNT_ANONYMIZE_CRON,
  ACCOUNT_ANONYMIZE_QUEUE,
  ACCOUNT_ANONYMIZE_QUEUE_OPTIONS,
  ACCOUNT_ANONYMIZE_TZ,
  createLogger,
  DUPLICATE_SCAN_CRON,
  DUPLICATE_SCAN_QUEUE,
  DUPLICATE_SCAN_QUEUE_OPTIONS,
  DUPLICATE_SCAN_TZ,
  EMAIL_QUEUE,
  EMAIL_QUEUE_OPTIONS,
  errorFields,
  EXAM_SWEEP_CRON,
  EXAM_SWEEP_QUEUE,
  EXAM_SWEEP_QUEUE_OPTIONS,
  IMPORT_VALIDATE_QUEUE,
  IMPORT_VALIDATE_QUEUE_OPTIONS,
  IMPORT_WRITE_QUEUE,
  IMPORT_WRITE_QUEUE_OPTIONS,
  parseEnv,
  SEARCH_RECONCILE_CRON,
  SEARCH_RECONCILE_QUEUE,
  SEARCH_RECONCILE_QUEUE_OPTIONS,
  SEARCH_RECONCILE_TZ,
  workerEnvSchema,
} from '@hsc/runtime';
import { runAccountAnonymize } from './accounts/anonymize';
import { runExamSweep } from './exams/sweep';
import { createEmailProcessor } from './email/processor';
import { createDevProvider, createResendProvider } from './email/provider';
import {
  createImportValidateProcessor,
  createImportWriteProcessor,
  reconcileImports,
  STALE_MINUTES_AT_START,
  STALE_MINUTES_PERIODIC,
} from './imports/processor';
import { runMonitor } from './monitoring/monitor';
import { rollUpSamples } from './monitoring/rollup';
import { createTelegramNotify, type Notify } from './monitoring/telegram';
import { createRevalidateNotifier } from './revalidate/notify';
import { runDuplicateScan } from './duplicates/scan';
import { runSearchReconcile } from './search/reconcile';
import { getAssetStore } from '@/lib/imports/asset-store';
import { cleanupAssets } from '@/lib/imports/cleanup';

const env = parseEnv(workerEnvSchema, process.env);
const log = createLogger({ service: 'worker', level: env.LOG_LEVEL });

// Pool max 5 (PRD M.6: worker 5 connections). pg-boss keeps its own small pool.
const prisma = createPrismaClient(env.DATABASE_URL, 5);
// The roles migration creates the pgboss schema (owned by app_worker), which has no CREATE on the database.
const boss = new PgBoss({ connectionString: env.DATABASE_URL, max: 3, createSchema: false });
boss.on('error', (err) => log.error('pg-boss error', errorFields(err)));

let timer: NodeJS.Timeout | undefined;
let reconcileTimer: NodeJS.Timeout | undefined;
let cleanupTimer: NodeJS.Timeout | undefined;
let monitorTimer: NodeJS.Timeout | undefined;
let rollupTimer: NodeJS.Timeout | undefined;
let stopping = false;

async function beat(): Promise<void> {
  try {
    await touchSystemHealth(prisma, WORKER_HEARTBEAT_KEY, { pid: process.pid });
  } catch (err) {
    log.error('heartbeat failed', errorFields(err));
  }
}

async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  log.info('shutting down', { signal });
  if (timer) clearInterval(timer);
  if (reconcileTimer) clearInterval(reconcileTimer);
  if (cleanupTimer) clearInterval(cleanupTimer);
  if (monitorTimer) clearInterval(monitorTimer);
  if (rollupTimer) clearInterval(rollupTimer);
  try {
    await boss.stop({ graceful: true, timeout: 25_000 });
    await prisma.$disconnect();
  } catch (err) {
    log.error('shutdown error', errorFields(err));
  }
  process.exit(0);
}

/** Telegram alerts (PRD M.10); shared by monitoring and the nightly search reconciliation. */
function createNotify(): Notify {
  return env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
    ? createTelegramNotify({
        apiBase: env.TELEGRAM_API_BASE,
        token: env.TELEGRAM_BOT_TOKEN,
        chatId: env.TELEGRAM_CHAT_ID,
        onFailure: (reason) => log.error('alert not sent', { reason }),
      })
    : // Development only (production requires the bot): log the alert and count it as delivered.
      (text) => {
        log.warn('alert', { text });
        return Promise.resolve(true);
      };
}
const notify = createNotify();

/** Alerts every minute and hourly sample retention (PRD M.10, M.12). No alerts without a bot. */
function startMonitoring(): void {
  let running = false;
  const check = async () => {
    if (running) return;
    running = true;
    try {
      await runMonitor({ prisma, notify });
    } catch (err) {
      log.error('monitor check failed', errorFields(err));
    } finally {
      running = false;
    }
  };
  const rollUp = () =>
    rollUpSamples(prisma).catch((err) => log.error('sample roll-up failed', errorFields(err)));
  void check();
  void rollUp();
  monitorTimer = setInterval(() => void check(), 60_000);
  rollupTimer = setInterval(() => void rollUp(), 60 * 60_000);
}

async function main(): Promise<void> {
  await boss.start();
  // The worker owns the pgboss schema and every queue (DEPLOYMENT §2.4); web only enqueues.
  // Every queue sets retentionSeconds, deleteAfterSeconds, expireInSeconds and warningQueueSize.
  await boss.createQueue(EMAIL_QUEUE, EMAIL_QUEUE_OPTIONS);
  const provider =
    env.EMAIL_PROVIDER === 'resend' && env.EMAIL_API_KEY
      ? createResendProvider({ apiKey: env.EMAIL_API_KEY })
      : createDevProvider(log);
  const processEmail = createEmailProcessor({
    provider,
    from: env.EMAIL_FROM,
    replyTo: env.EMAIL_REPLY_TO,
    log,
  });
  // Low concurrency on purpose: 384 MB worker budget (PRD M.4) and provider rate limits.
  await boss.work(EMAIL_QUEUE, { batchSize: 5, pollingIntervalSeconds: 5 }, processEmail);
  log.info('email queue ready', { provider: env.EMAIL_PROVIDER });

  // Import pipeline (PRD E.8): validation may queue (web caps it at 3), commit and rollback share one
  // `singleton` queue so only one write job runs. batchSize 1 and one poller each keep memory bounded.
  await boss.createQueue(IMPORT_VALIDATE_QUEUE, IMPORT_VALIDATE_QUEUE_OPTIONS);
  await boss.createQueue(IMPORT_WRITE_QUEUE, IMPORT_WRITE_QUEUE_OPTIONS);
  await boss.work(
    IMPORT_VALIDATE_QUEUE,
    { batchSize: 1, pollingIntervalSeconds: 5 },
    createImportValidateProcessor({ prisma, log }),
  );
  await boss.work(
    IMPORT_WRITE_QUEUE,
    { batchSize: 1, pollingIntervalSeconds: 5 },
    createImportWriteProcessor({
      prisma,
      log,
      revalidate: createRevalidateNotifier({
        webUrl: env.WEB_INTERNAL_URL,
        secret: env.REVALIDATE_SECRET,
        log,
      }),
    }),
  );
  const reconcile = (staleMinutes: number) =>
    reconcileImports({
      prisma,
      log,
      staleMinutes,
      sendValidate: (batchId) => boss.send(IMPORT_VALIDATE_QUEUE, { batchId }),
      sendCommit: (batchId, requestedById) =>
        boss.send(IMPORT_WRITE_QUEUE, { kind: 'commit', batchId, requestedById }),
    }).catch((err) => log.error('import reconcile failed', errorFields(err)));
  await reconcile(STALE_MINUTES_AT_START);
  reconcileTimer = setInterval(() => void reconcile(STALE_MINUTES_PERIODIC), 5 * 60_000);
  log.info('import queues ready');
  const cleanup = () =>
    cleanupAssets(prisma, getAssetStore())
      .then((r) => log.info('asset clean-up finished', r))
      .catch((err) => log.error('asset clean-up failed', errorFields(err)));
  void cleanup();
  cleanupTimer = setInterval(() => void cleanup(), 6 * 60 * 60_000);
  startMonitoring();
  // PRD D.3.7: QuestionSearch reconciliation every night at 03:00 Asia/Dhaka (pg-boss cron, singleton queue).
  await boss.createQueue(SEARCH_RECONCILE_QUEUE, SEARCH_RECONCILE_QUEUE_OPTIONS);
  await boss.schedule(SEARCH_RECONCILE_QUEUE, SEARCH_RECONCILE_CRON, null, {
    tz: SEARCH_RECONCILE_TZ,
  });
  await boss.work(
    SEARCH_RECONCILE_QUEUE,
    { batchSize: 1, pollingIntervalSeconds: 60 },
    async () => {
      await runSearchReconcile({ prisma, log, notify });
    },
  );
  // PRD J.7: weekly near-duplicate scan (Sunday 04:00 Asia/Dhaka). Files pairs for review; never merges.
  await boss.createQueue(DUPLICATE_SCAN_QUEUE, DUPLICATE_SCAN_QUEUE_OPTIONS);
  await boss.schedule(DUPLICATE_SCAN_QUEUE, DUPLICATE_SCAN_CRON, null, { tz: DUPLICATE_SCAN_TZ });
  await boss.work(DUPLICATE_SCAN_QUEUE, { batchSize: 1, pollingIntervalSeconds: 60 }, async () => {
    await runDuplicateScan({ prisma, log });
  });
  // PRD C.1 / OV-20: nightly anonymisation of accounts deleted 30+ days ago (03:30 Asia/Dhaka). Idempotent.
  await boss.createQueue(ACCOUNT_ANONYMIZE_QUEUE, ACCOUNT_ANONYMIZE_QUEUE_OPTIONS);
  await boss.schedule(ACCOUNT_ANONYMIZE_QUEUE, ACCOUNT_ANONYMIZE_CRON, null, {
    tz: ACCOUNT_ANONYMIZE_TZ,
  });
  await boss.work(
    ACCOUNT_ANONYMIZE_QUEUE,
    { batchSize: 1, pollingIntervalSeconds: 60 },
    async () => {
      await runAccountAnonymize({ prisma, log });
    },
  );
  // PRD G.8: exam deadline sweeper every 60 seconds (pg-boss cron, singleton queue). Idempotent.
  await boss.createQueue(EXAM_SWEEP_QUEUE, EXAM_SWEEP_QUEUE_OPTIONS);
  await boss.schedule(EXAM_SWEEP_QUEUE, EXAM_SWEEP_CRON, null);
  await boss.work(EXAM_SWEEP_QUEUE, { batchSize: 1, pollingIntervalSeconds: 10 }, async () => {
    await runExamSweep({ prisma, log });
  });
  // The heartbeat starts only now, so a healthy worker means the pgboss schema and queues exist
  // (web's depends_on: worker healthy relies on this).
  await beat();
  timer = setInterval(() => void beat(), env.WORKER_HEARTBEAT_SECONDS * 1000);
  log.info('worker started', { heartbeatSeconds: env.WORKER_HEARTBEAT_SECONDS });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

main().catch((err) => {
  log.error('worker failed to start', errorFields(err));
  process.exit(1);
});
