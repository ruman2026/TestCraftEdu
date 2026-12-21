import { uuidv7 } from '../../../../packages/db/src/uuid';
import type { HostInput } from './host-input';

/** The one method of `pg.Client` this needs, so tests and the script share it. */
export interface Queryable {
  query(sql: string, params: unknown[]): Promise<unknown>;
}

export const HEALTH_KEYS = {
  sample: 'host.sample',
  disk: 'host.disk',
  oom: 'host.oom',
  dump: 'backup.dump',
  base: 'backup.base',
} as const;

async function health(db: Queryable, key: string, at: Date, detail: object | null): Promise<void> {
  await db.query(
    `INSERT INTO system_health (id, key, "lastSeenAt", detail) VALUES ($1, $2, $3, $4)
     ON CONFLICT (key) DO UPDATE SET "lastSeenAt" = EXCLUDED."lastSeenAt", detail = EXCLUDED.detail`,
    [uuidv7(), key, at, detail === null ? null : JSON.stringify(detail)],
  );
}

/**
 * Plain SQL, no Prisma: this runs as a second process inside the worker's 384 MB container every
 * minute (DEPLOYMENT §5 departure 3), so it has to stay small.
 */
export async function storeHostInput(db: Queryable, input: HostInput, now: Date): Promise<void> {
  for (const s of input.samples) {
    await db.query(
      `INSERT INTO resource_sample
         (id, "sampledAt", service, "intervalSeconds", "cpuPercent", "memBytes", "memLimitBytes")
       VALUES ($1, $2, $3, 60, $4, $5, $6)`,
      [uuidv7(), now, s.service, s.cpuPercent, s.memBytes, s.memLimitBytes],
    );
  }
  if (input.samples.length > 0) await health(db, HEALTH_KEYS.sample, now, null);
  if (input.disk) await health(db, HEALTH_KEYS.disk, now, input.disk);
  const lastOom = input.ooms.reduce(
    (a, b) => (b.atSeconds > (a?.atSeconds ?? 0) ? b : a),
    input.ooms[0],
  );
  if (lastOom) {
    await health(db, HEALTH_KEYS.oom, new Date(lastOom.atSeconds * 1000), {
      container: lastOom.container,
    });
  }
  for (const kind of input.backups) await health(db, HEALTH_KEYS[kind], now, null);
}
