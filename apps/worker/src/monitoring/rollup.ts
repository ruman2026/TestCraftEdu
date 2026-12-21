import { uuidv7, type PrismaClient } from '@hsc/db';

const DAY = 24 * 60 * 60_000;
const BUCKET_MS = 15 * 60_000;

/**
 * PRD M.12 retention: 1-minute samples for 7 days, 15-minute rollups after that, nothing past 30
 * days. A rollup keeps the peak memory and the average CPU. Ids are made here (PRD D.1).
 */
export async function rollUpSamples(prisma: PrismaClient, now: Date = new Date()) {
  // Cut on a bucket edge so no bucket is rolled up in two halves.
  const cutoff = new Date(Math.floor((now.getTime() - 7 * DAY) / BUCKET_MS) * BUCKET_MS);
  return prisma.$transaction(async (tx) => {
    const buckets = await tx.$queryRaw<
      Array<{ at: Date; service: string; cpu: number; mem: bigint; lim: bigint }>
    >`SELECT date_bin('15 minutes', "sampledAt", TIMESTAMPTZ '2000-01-01T00:00:00Z') AS at,
             service,
             avg("cpuPercent") AS cpu,
             max("memBytes") AS mem,
             max("memLimitBytes") AS lim
        FROM resource_sample
       WHERE "intervalSeconds" = 60 AND "sampledAt" < ${cutoff}
       GROUP BY 1, 2`;
    if (buckets.length > 0) {
      await tx.resourceSample.createMany({
        data: buckets.map((b) => ({
          id: uuidv7(),
          sampledAt: b.at,
          service: b.service,
          intervalSeconds: BUCKET_MS / 1000,
          cpuPercent: b.cpu,
          memBytes: b.mem,
          memLimitBytes: b.lim,
        })),
      });
      await tx.resourceSample.deleteMany({
        where: { intervalSeconds: 60, sampledAt: { lt: cutoff } },
      });
    }
    const { count } = await tx.resourceSample.deleteMany({
      where: { sampledAt: { lt: new Date(now.getTime() - 30 * DAY) } },
    });
    return { rolledUp: buckets.length, expired: count };
  });
}
