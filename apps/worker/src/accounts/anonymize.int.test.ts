import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Logger } from '@hsc/runtime';
import { ACCOUNT_ANONYMIZE_QUEUE_OPTIONS, ACCOUNT_RETENTION_DAYS } from '@hsc/runtime';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { runAccountAnonymize } from './anonymize';

// The nightly job (PRD C.1, OV-20, P2-S10a). The scrubbing rules are tested in web (anonymize.int.test.ts); this covers the
// worker entry point: 30 days from the request, as the worker database role, with counts only in the log.
const logged: { msg: string; fields: unknown }[] = [];
const log = {
  info: (msg: string, fields: unknown) => logged.push({ msg, fields }),
  warn: () => {},
  error: () => {},
  debug: () => {},
} as unknown as Logger;
const DAY = 86_400_000;
const T0 = new Date('2026-05-01T00:00:00Z');

beforeEach(async () => {
  logged.length = 0;
  await wipe();
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

async function deletedAt(email: string, requestedAt: Date) {
  const u = await makeUser(prisma, { email, password: true, sessions: 1 });
  await prisma.user.update({
    where: { id: u.id },
    data: { status: 'DELETED', deleteRequestedAt: requestedAt, displayName: 'রহিম' },
  });
  return u;
}

describe('runAccountAnonymize', () => {
  it('anonymises accounts whose request is 30 days old and leaves younger ones', async () => {
    expect(ACCOUNT_RETENTION_DAYS).toBe(30);
    const old = await deletedAt('old@example.com', T0);
    const young = await deletedAt('young@example.com', new Date(T0.getTime() + 5 * DAY));
    const result = await runAccountAnonymize({
      prisma,
      log,
      now: new Date(T0.getTime() + 30 * DAY),
    });
    expect(result).toEqual({ anonymized: 1, skipped: 0 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: old.id } })).email).toBe(
      `deleted+${old.id}@deleted.invalid`,
    );
    expect(await prisma.account.count({ where: { userId: old.id } })).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: young.id } })).email).toBe(
      'young@example.com',
    );
    // counts only: no name, address or number in the log line
    expect(JSON.stringify(logged)).not.toMatch(/old@example|young@example|রহিম/);
    // a second night changes nothing and logs nothing
    logged.length = 0;
    expect(
      await runAccountAnonymize({ prisma, log, now: new Date(T0.getTime() + 31 * DAY) }),
    ).toEqual({ anonymized: 0, skipped: 0 });
    expect(logged).toEqual([]);
  });

  it('the queue declares all four limits CLAUDE.md asks for, and never overlaps itself', () => {
    expect(ACCOUNT_ANONYMIZE_QUEUE_OPTIONS).toMatchObject({
      policy: 'singleton',
      retentionSeconds: expect.any(Number),
      deleteAfterSeconds: expect.any(Number),
      expireInSeconds: expect.any(Number),
      warningQueueSize: expect.any(Number),
    });
  });
});
