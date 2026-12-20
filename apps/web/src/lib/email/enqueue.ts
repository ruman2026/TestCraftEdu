import { PgBoss } from 'pg-boss';
import { EMAIL_QUEUE, emailJobSchema, errorFields, type EmailJob } from '@hsc/runtime';
import { getEnv } from '../env';
import { getLogger } from '../logger';

/**
 * Web only ENQUEUES. The worker owns the pgboss schema and the queue (DEPLOYMENT §2.4), so this
 * client never supervises, schedules or migrates. Email is never sent in a request (PRD C.1).
 */
const g = globalThis as unknown as { __hscBoss?: Promise<PgBoss> };

function boss(): Promise<PgBoss> {
  g.__hscBoss ??= (async () => {
    const b = new PgBoss({
      connectionString: getEnv().DATABASE_URL,
      max: 2,
      supervise: false,
      schedule: false,
      migrate: false,
    });
    b.on('error', (err) => getLogger().error('pg-boss (web) error', errorFields(err)));
    await b.start();
    return b;
  })();
  return g.__hscBoss;
}

/**
 * Fire-and-forget safe: validates the payload, never throws, never logs the link or address.
 * A failed enqueue is logged and the user can request a new link; it must not break sign-up or reset.
 */
export async function enqueueEmail(job: EmailJob): Promise<void> {
  try {
    const parsed = emailJobSchema.parse(job);
    await (await boss()).send(EMAIL_QUEUE, parsed);
  } catch (err) {
    getLogger().error('email enqueue failed', { kind: job.kind, ...errorFields(err) });
  }
}
