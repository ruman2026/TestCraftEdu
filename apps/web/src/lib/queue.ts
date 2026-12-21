import { PgBoss } from 'pg-boss';
import { errorFields } from '@hsc/runtime';
import { getEnv } from './env';
import { getLogger } from './logger';

/**
 * Web only ENQUEUES. The worker owns the pgboss schema and every queue (DEPLOYMENT §2.4), so this client
 * never supervises, schedules or migrates. One small connection pool for all queues.
 */
const g = globalThis as unknown as { __hscBoss?: Promise<PgBoss> };

export function getBoss(): Promise<PgBoss> {
  const fresh = (g.__hscBoss ??= (async () => {
    const b = new PgBoss({
      connectionString: getEnv().DATABASE_URL,
      max: 2,
      supervise: false,
      schedule: false,
      migrate: false,
      // pg-boss's instance registry upserts its own row; app_web holds no UPDATE on pgboss (0007_roles).
      registerInstance: false,
    });
    b.on('error', (err) => getLogger().error('pg-boss (web) error', errorFields(err)));
    await b.start();
    return b;
  })());
  // A failed start (the worker has not created the pgboss schema yet) must not be cached forever.
  fresh.catch(() => {
    if (g.__hscBoss === fresh) g.__hscBoss = undefined;
  });
  return fresh;
}
