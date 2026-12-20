import { PgBoss } from 'pg-boss';
import { createPrismaClient, touchSystemHealth, WORKER_HEARTBEAT_KEY } from '@hsc/db';
import {
  createLogger,
  EMAIL_QUEUE,
  EMAIL_QUEUE_OPTIONS,
  errorFields,
  parseEnv,
  workerEnvSchema,
} from '@hsc/runtime';
import { createEmailProcessor } from './email/processor';
import { createDevProvider, createResendProvider } from './email/provider';

const env = parseEnv(workerEnvSchema, process.env);
const log = createLogger({ service: 'worker', level: env.LOG_LEVEL });

// Pool max 5 (PRD M.6: worker 5 connections). pg-boss keeps its own small pool.
const prisma = createPrismaClient(env.DATABASE_URL, 5);
const boss = new PgBoss({ connectionString: env.DATABASE_URL, max: 3 });
boss.on('error', (err) => log.error('pg-boss error', errorFields(err)));

let timer: NodeJS.Timeout | undefined;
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
  try {
    await boss.stop({ graceful: true, timeout: 25_000 });
    await prisma.$disconnect();
  } catch (err) {
    log.error('shutdown error', errorFields(err));
  }
  process.exit(0);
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
