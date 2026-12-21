import type { PrismaClient } from '@hsc/db';
import { evaluate, LIMITS, plan, type Facts } from './checks';
import { HEALTH_KEYS } from './store';
import type { Notify } from './telegram';

const STATE_KEY = 'monitor.state';

interface State {
  since: number;
  failedCount: number | null;
  sent: Record<string, number>;
}

function readState(detail: unknown, now: Date): State {
  const d = (typeof detail === 'object' && detail !== null ? detail : {}) as Partial<State>;
  return {
    since: typeof d.since === 'number' ? d.since : now.getTime(),
    failedCount: typeof d.failedCount === 'number' ? d.failedCount : null,
    sent: typeof d.sent === 'object' && d.sent !== null ? d.sent : {},
  };
}

async function gather(prisma: PrismaClient, state: State, now: Date): Promise<Facts> {
  const [archiver] = await prisma.$queryRaw<
    Array<{
      archiving: boolean;
      failed: bigint;
      lastFailed: Date | null;
      lastArchived: Date | null;
      walBytes: bigint;
    }>
  >`SELECT current_setting('archive_mode') <> 'off' AS archiving,
           failed_count AS failed,
           last_failed_time AS "lastFailed",
           last_archived_time AS "lastArchived",
           (SELECT coalesce(sum(size), 0)::bigint FROM pg_ls_waldir()) AS "walBytes"
      FROM pg_stat_archiver`;
  if (!archiver) throw new Error('pg_stat_archiver returned no row');
  const health = await prisma.systemHealth.findMany({
    where: { key: { in: Object.values(HEALTH_KEYS) } },
    select: { key: true, lastSeenAt: true, detail: true },
  });
  const row = (key: string) => health.find((h) => h.key === key);
  const disk = row(HEALTH_KEYS.disk)?.detail as Facts['disk'] | undefined;
  const oom = row(HEALTH_KEYS.oom);
  const samples = await prisma.resourceSample.findMany({
    where: {
      intervalSeconds: 60,
      sampledAt: { gt: new Date(now.getTime() - LIMITS.memoryMs - 60_000) },
    },
    select: { service: true, sampledAt: true, memBytes: true, memLimitBytes: true },
    take: 200,
    orderBy: { sampledAt: 'desc' },
  });
  return {
    now,
    since: new Date(state.since),
    archiving: archiver.archiving,
    failedCount: Number(archiver.failed),
    previousFailedCount: state.failedCount,
    lastFailedAt: archiver.lastFailed,
    lastArchivedAt: archiver.lastArchived,
    walBytes: Number(archiver.walBytes),
    lastDumpAt: row(HEALTH_KEYS.dump)?.lastSeenAt ?? null,
    lastBaseAt: row(HEALTH_KEYS.base)?.lastSeenAt ?? null,
    lastSampleAt: row(HEALTH_KEYS.sample)?.lastSeenAt ?? null,
    disk: disk ?? null,
    oom: oom
      ? { at: oom.lastSeenAt, container: (oom.detail as { container: string }).container }
      : null,
    samples: samples.map((s) => ({
      service: s.service,
      sampledAt: s.sampledAt,
      memBytes: Number(s.memBytes),
      memLimitBytes: Number(s.memLimitBytes),
    })),
  };
}

/**
 * One check (every minute). State lives in SystemHealth, so failures that happen while the worker is
 * down still alert after it starts. A message that could not be sent is tried again next minute.
 */
export async function runMonitor(deps: {
  prisma: PrismaClient;
  notify: Notify;
  now?: Date;
}): Promise<void> {
  const { prisma, notify } = deps;
  const now = deps.now ?? new Date();
  const stored = await prisma.systemHealth.findUnique({
    where: { key: STATE_KEY },
    select: { detail: true },
  });
  const state = readState(stored?.detail, now);
  const facts = await gather(prisma, state, now);
  const sent = { ...state.sent };
  let walUnsent = false;
  for (const m of plan(evaluate(facts), state.sent, now)) {
    if (m.text !== '' && !(await notify(m.text))) {
      if (m.key === 'wal.failed') walUnsent = true;
      continue;
    }
    if (m.sentAt === null) delete sent[m.key];
    else sent[m.key] = m.sentAt;
  }
  // Keep the old count until the alert has gone out, so a failed send cannot lose it. A count that
  // went down (statistics reset) simply becomes the new baseline.
  const detail = {
    since: state.since,
    failedCount: walUnsent ? state.failedCount : facts.failedCount,
    sent,
  };
  await prisma.systemHealth.upsert({
    where: { key: STATE_KEY },
    create: { key: STATE_KEY, lastSeenAt: now, detail },
    update: { lastSeenAt: now, detail },
  });
}
