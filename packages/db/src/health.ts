import type { PrismaClient } from './generated/prisma/client';

export const WORKER_HEARTBEAT_KEY = 'worker.heartbeat';

/** Upsert a SystemHealth row (PRD M.10, M.13). Id comes from Prisma's client-side uuid(7). */
export async function touchSystemHealth(
  prisma: PrismaClient,
  key: string,
  detail?: Record<string, string | number | boolean>,
  now: Date = new Date(),
): Promise<void> {
  await prisma.systemHealth.upsert({
    where: { key },
    create: { key, lastSeenAt: now, ...(detail ? { detail } : {}) },
    update: { lastSeenAt: now, ...(detail ? { detail } : {}) },
  });
}

/** True when the key was touched within `maxAgeSeconds`. Used by the worker container healthcheck. */
export async function isHealthFresh(
  prisma: PrismaClient,
  key: string,
  maxAgeSeconds: number,
  now: Date = new Date(),
): Promise<boolean> {
  const row = await prisma.systemHealth.findUnique({
    where: { key },
    select: { lastSeenAt: true },
  });
  if (!row) return false;
  return now.getTime() - row.lastSeenAt.getTime() <= maxAgeSeconds * 1000;
}
