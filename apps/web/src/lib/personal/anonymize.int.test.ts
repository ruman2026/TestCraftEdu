import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { generateReferenceCode, uuidv7 } from '@hsc/db';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { seedDefaultPlans, type SeededPlans } from '@/lib/plans/test-support';
import { requestAccountDeletion } from './account';
import {
  ANONYMIZED_MSISDN,
  ANONYMIZED_NAME,
  anonymizeAccount,
  anonymizeDeletedAccounts,
  anonymizedEmail,
} from './anonymize';

// PRD C.1 / OV-20 (P2-S10a) against real PostgreSQL: a DELETED account is anonymised 30 days after the request, its
// payment and audit rows survive with the number and IP scrubbed, and the job is idempotent and never touches anyone else.

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date('2026-03-01T10:00:00Z');
let plans: SeededPlans;
let accountId: string;

const clearPayments = () =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    await tx.paymentAuditLog.deleteMany();
    await tx.entitlement.deleteMany();
    await tx.payment.deleteMany();
  });

async function pay(userId: string, trxId: string) {
  const id = uuidv7();
  await prisma.payment.create({
    data: {
      id,
      userId,
      planId: plans.m1.id,
      method: 'BKASH_SEND_MONEY',
      receivingAccountId: accountId,
      priceBdtSnapshot: 149,
      amountBdtClaimed: 149,
      senderMsisdn: '01712345678',
      trxId,
      userReferenceCode: 'ABC234',
      status: 'APPROVED',
      ipHash: 'f'.repeat(64),
    },
  });
  return id;
}

/** A student with the personal data the job must remove. */
async function studentWithData(email: string) {
  const u = await makeUser(prisma, { email, password: true, google: true, sessions: 2 });
  await prisma.user.update({
    where: { id: u.id },
    data: { displayName: 'রহিম উদ্দিন', image: 'https://example.test/me.png', hscYear: 2027 },
  });
  await prisma.verification.create({
    data: {
      identifier: `reset-password:tok-${u.id}`,
      value: u.id,
      expiresAt: new Date(T0.getTime() + DAY),
    },
  });
  await prisma.verification.create({
    data: { identifier: email, value: 'otp', expiresAt: new Date(T0.getTime() + DAY) },
  });
  return u;
}

beforeAll(async () => {
  await wipe();
});
afterAll(async () => {
  await clearPayments();
  await prisma.paymentReceivingAccount.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await clearPayments();
  await prisma.paymentReceivingAccount.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await wipe();
  plans = await seedDefaultPlans(prisma);
  accountId = uuidv7();
  await prisma.paymentReceivingAccount.create({
    data: { id: accountId, method: 'BKASH_SEND_MONEY', msisdn: '01700000001', label: 'test' },
  });
});

describe('account anonymisation job (PRD C.1)', () => {
  it('scrubs the personal data of an account deleted 30 days ago and keeps the payment and audit records', async () => {
    const victim = await studentWithData('rahim@example.com');
    const trx = '9BH2KX4LQ1';
    const paymentId = await pay(victim.id, trx);
    await prisma.paymentAuditLog.create({
      data: { id: uuidv7(), paymentId, actorId: victim.id, action: 'SUBMITTED' },
    });
    expect(await requestAccountDeletion(prisma, victim, T0)).toMatchObject({ status: 200 });

    const run = await anonymizeDeletedAccounts(prisma, { now: new Date(T0.getTime() + 30 * DAY) });
    expect(run).toEqual({ anonymized: 1, skipped: 0 });

    const u = await prisma.user.findUniqueOrThrow({ where: { id: victim.id } });
    expect(u).toMatchObject({
      status: 'DELETED',
      displayName: ANONYMIZED_NAME,
      email: anonymizedEmail(victim.id),
      emailVerified: false,
      image: null,
      hscYear: null,
      groupId: null,
    });
    expect(u.anonymizedAt).toEqual(new Date(T0.getTime() + 30 * DAY));
    expect(u.deleteRequestedAt).toEqual(T0); // the request time is history, not personal data
    expect(await prisma.account.count({ where: { userId: victim.id } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: victim.id } })).toBe(0);
    expect(await prisma.verification.count()).toBe(0);

    const p = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(p).toMatchObject({
      senderMsisdn: ANONYMIZED_MSISDN,
      ipHash: null,
      trxId: trx,
      amountBdtClaimed: 149,
      status: 'APPROVED',
      userId: victim.id,
    });
    expect(await prisma.paymentAuditLog.count({ where: { paymentId } })).toBe(1);
    const audit = await prisma.auditLog.findMany({
      where: { entityId: victim.id, action: 'account.anonymized' },
    });
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit[0])).not.toContain('rahim@example.com');
  });

  it('waits the full 30 days, ignores ACTIVE accounts, and never touches other users', async () => {
    const victim = await studentWithData('v@example.com');
    const bystander = await studentWithData('b@example.com');
    await requestAccountDeletion(prisma, victim, T0);

    const early = await anonymizeDeletedAccounts(prisma, {
      now: new Date(T0.getTime() + 29 * DAY),
    });
    expect(early.anonymized).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).email).toBe(
      'v@example.com',
    );

    await anonymizeDeletedAccounts(prisma, { now: new Date(T0.getTime() + 31 * DAY) });
    const b = await prisma.user.findUniqueOrThrow({ where: { id: bystander.id } });
    expect([b.email, b.displayName, b.anonymizedAt]).toEqual(['b@example.com', 'রহিম উদ্দিন', null]);
    expect(await prisma.account.count({ where: { userId: bystander.id } })).toBe(2);
    expect(await prisma.session.count({ where: { userId: bystander.id } })).toBe(2);
  });

  it('is idempotent: a second run, or anonymising a finished account directly, changes nothing', async () => {
    const victim = await studentWithData('i@example.com');
    await requestAccountDeletion(prisma, victim, T0);
    const now = new Date(T0.getTime() + 40 * DAY);
    expect(await anonymizeDeletedAccounts(prisma, { now })).toEqual({ anonymized: 1, skipped: 0 });
    expect(await anonymizeDeletedAccounts(prisma, { now })).toEqual({ anonymized: 0, skipped: 0 });
    expect(await anonymizeAccount(prisma, victim.id, now)).toBe(false);
    expect(
      await prisma.auditLog.count({ where: { entityId: victim.id, action: 'account.anonymized' } }),
    ).toBe(1);
  });

  it('refuses an account that is not DELETED, whatever its deleteRequestedAt says', async () => {
    const active = await makeUser(prisma, { email: 'a@example.com' });
    await prisma.user.update({ where: { id: active.id }, data: { deleteRequestedAt: T0 } });
    expect(await anonymizeAccount(prisma, active.id, new Date(T0.getTime() + 60 * DAY))).toBe(
      false,
    );
    expect((await prisma.user.findUniqueOrThrow({ where: { id: active.id } })).email).toBe(
      'a@example.com',
    );
  });

  it('the anonymised address is unique per account and the reference code survives for the payment trail', async () => {
    const a = await makeUser(prisma, { email: 'x1@example.com' });
    const b = await makeUser(prisma, { email: 'x2@example.com' });
    const before = await prisma.user.findMany({
      where: { id: { in: [a.id, b.id] } },
      select: { id: true, referenceCode: true },
    });
    await requestAccountDeletion(prisma, a, T0);
    await requestAccountDeletion(prisma, b, T0);
    expect(
      await anonymizeDeletedAccounts(prisma, { now: new Date(T0.getTime() + 30 * DAY) }),
    ).toEqual({ anonymized: 2, skipped: 0 });
    const after = await prisma.user.findMany({
      where: { id: { in: [a.id, b.id] } },
      select: { id: true, email: true, referenceCode: true },
    });
    expect(new Set(after.map((x) => x.email)).size).toBe(2);
    for (const x of after)
      expect(x.referenceCode).toBe(before.find((y) => y.id === x.id)?.referenceCode);
    expect(generateReferenceCode()).toMatch(/^[0-9A-HJKMNP-TV-Z]{6}$/);
  });
});
