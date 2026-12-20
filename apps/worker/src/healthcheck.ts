// Container healthcheck (PRD M.13): exit 0 if the heartbeat row is fresh, else 1.
import { createPrismaClient, isHealthFresh, WORKER_HEARTBEAT_KEY } from '@hsc/db';
import { parseEnv, workerEnvSchema } from '@hsc/runtime';

const env = parseEnv(workerEnvSchema, process.env);
const prisma = createPrismaClient(env.DATABASE_URL, 1);
try {
  const ok = await isHealthFresh(prisma, WORKER_HEARTBEAT_KEY, env.WORKER_HEARTBEAT_SECONDS * 3);
  process.exitCode = ok ? 0 : 1;
} catch {
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
