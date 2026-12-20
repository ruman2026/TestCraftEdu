import { PgBoss } from 'pg-boss';
import { createPrismaClient, touchSystemHealth, WORKER_HEARTBEAT_KEY } from '@hsc/db';
import { createLogger, errorFields, parseEnv, workerEnvSchema } from '@hsc/runtime';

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
  // No business queues yet: import, sweeper and refresh jobs arrive in later slices. Every queue
  // added later must set retentionSeconds, deleteAfterSeconds, expireInSeconds, warningQueueSize.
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
