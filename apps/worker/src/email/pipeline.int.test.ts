import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgBoss } from 'pg-boss';
import { createLogger, EMAIL_QUEUE, EMAIL_QUEUE_OPTIONS } from '@hsc/runtime';
import { createEmailProcessor } from './processor';
import type { EmailProvider, OutgoingEmail } from './provider';

// Web-side enqueue reads its env lazily; set it before the first call.
const URL_ = process.env['TEST_DATABASE_URL'] ?? '';
Object.assign(process.env, {
  DATABASE_URL: URL_,
  BETTER_AUTH_URL: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 's'.repeat(40),
  BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:3000',
  AUDIT_IP_HASH_SECRET: 'h'.repeat(40),
  SUPPORT_CONTACT: 'support@example.com',
});

let worker: PgBoss;
const attempts: OutgoingEmail[] = [];
let failTimes = 0;
const provider: EmailProvider = {
  async send(m) {
    attempts.push(m);
    if (attempts.length <= failTimes) throw new Error('resend responded 503');
  },
};
const log = createLogger({ service: 'w', level: 'error', write: () => undefined });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 20_000) {
  const end = Date.now() + ms;
  while (!cond() && Date.now() < end) await sleep(200);
}

beforeAll(async () => {
  worker = new PgBoss({ connectionString: URL_, max: 3 });
  await worker.start();
  // Production limits, except a 1 s retry delay so the test does not wait 30 s per attempt.
  await worker.createQueue(EMAIL_QUEUE, {
    ...EMAIL_QUEUE_OPTIONS,
    retryDelay: 1,
    retryBackoff: false,
  });
  await worker.work(
    EMAIL_QUEUE,
    { batchSize: 5, pollingIntervalSeconds: 0.5 },
    createEmailProcessor({ provider, from: 'T <n@x.co>', log }),
  );
});
afterAll(async () => {
  await worker.stop({ graceful: false });
});

describe('verification / reset email pipeline (PRD C.1, N.4.1 #18)', () => {
  it('production queue limits are the PRD M.7 ones', () => {
    expect(EMAIL_QUEUE_OPTIONS).toMatchObject({
      retryLimit: 3,
      retentionSeconds: 3600,
      deleteAfterSeconds: 3600,
      expireInSeconds: 120,
      warningQueueSize: 500,
    });
  });

  it('web enqueue returns at once; the worker sends the Bengali email', async () => {
    const { enqueueEmail } = await import('../../../web/src/lib/email/enqueue');
    attempts.length = 0;
    failTimes = 0;
    const t0 = Date.now();
    await enqueueEmail({
      kind: 'verify-email',
      to: 'pipe@example.com',
      url: 'https://example.com/v?token=abc',
    });
    expect(Date.now() - t0).toBeLessThan(3000);
    await until(() => attempts.length >= 1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({
      to: 'pipe@example.com',
      subject: 'ইমেইল যাচাই করো — TestCraftEdu',
    });
  });

  it('a provider failure is retried and the same idempotency key is reused', async () => {
    const { enqueueEmail } = await import('../../../web/src/lib/email/enqueue');
    attempts.length = 0;
    failTimes = 2;
    await enqueueEmail({
      kind: 'reset-password',
      to: 'retry@example.com',
      url: 'https://example.com/r?token=abc',
    });
    await until(() => attempts.length >= 3);
    expect(attempts).toHaveLength(3); // fail, fail, success
    expect(new Set(attempts.map((a) => a.idempotencyKey)).size).toBe(1);
  }, 30_000);

  it('a provider that always fails stops after 1 + 3 retries', async () => {
    const { enqueueEmail } = await import('../../../web/src/lib/email/enqueue');
    attempts.length = 0;
    failTimes = 999;
    await enqueueEmail({
      kind: 'reset-password',
      to: 'dead@example.com',
      url: 'https://example.com/r?token=abc',
    });
    await until(() => attempts.length >= 4);
    await sleep(3000); // prove no fifth attempt arrives
    expect(attempts).toHaveLength(4);
    failTimes = 0;
  }, 40_000);

  it('an invalid payload never reaches the queue and never throws into the caller', async () => {
    const { enqueueEmail } = await import('../../../web/src/lib/email/enqueue');
    attempts.length = 0;
    await expect(
      enqueueEmail({ kind: 'reset-password', to: 'not-an-email', url: 'nope' }),
    ).resolves.toBeUndefined();
    await sleep(1500);
    expect(attempts).toHaveLength(0);
  });
});
