import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient, generateReferenceCode, uuidv7, wipeQuestionsForTests } from './index';

// Migration 0016 (PRD D.7, I.3, I.5, I.7; N.4.1 Fix #12): the constraints the application code relies on, tested against
// real PostgreSQL with direct inserts, so they hold even if application code is wrong.

const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 2);
let userA = '';
let userB = '';
let planId = '';
let accountId = '';

const pay = (over: Record<string, unknown> = {}) =>
  prisma.payment.create({
    data: {
      id: uuidv7(),
      userId: userA,
      planId,
      method: 'BKASH_SEND_MONEY',
      receivingAccountId: accountId,
      priceBdtSnapshot: 499,
      amountBdtClaimed: 499,
      senderMsisdn: '01712345678',
      trxId: '9BH2KX4LQ1',
      userReferenceCode: 'HK7Q2M',
      ...over,
    },
  });

async function makeUser(): Promise<string> {
  const id = uuidv7();
  await prisma.user.create({
    data: {
      id,
      displayName: 'T',
      email: `${id}@example.com`,
      referenceCode: generateReferenceCode(),
    },
  });
  return id;
}

beforeAll(async () => {
  await wipeQuestionsForTests(prisma);
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();
  userA = await makeUser();
  userB = await makeUser();
  planId = uuidv7();
  await prisma.plan.create({
    data: {
      id: planId,
      code: 'T_PREMIUM',
      audience: 'STUDENT',
      nameBn: 'প',
      nameEn: 'P',
      priceBdt: 499,
      durationDays: 180,
      rank: 10,
      isFree: false,
    },
  });
  accountId = uuidv7();
  await prisma.paymentReceivingAccount.create({
    data: { id: accountId, method: 'BKASH_SEND_MONEY', msisdn: '01700000000', label: 't' },
  });
});
afterAll(async () => {
  await wipeQuestionsForTests(prisma);
  await prisma.user.deleteMany();
  await prisma.$disconnect();
});

describe('payment_active_trx_unique (partial unique on method + trxId for PENDING/APPROVED)', () => {
  it('blocks a second PENDING or APPROVED row with the same trxId, whoever submits it', async () => {
    const a = await pay({ trxId: 'UNIQ0001AA' });
    await expect(pay({ trxId: 'UNIQ0001AA', userId: userB })).rejects.toThrow(
      /payment_active_trx_unique|Unique constraint/,
    );
    await prisma.payment.update({ where: { id: a.id }, data: { status: 'APPROVED' } });
    await expect(pay({ trxId: 'UNIQ0001AA', userId: userB })).rejects.toThrow(
      /payment_active_trx_unique|Unique constraint/,
    );
  });

  it('REJECTED and REVERSED rows never block a resubmission; any number of them may share a trxId', async () => {
    const a = await pay({ trxId: 'UNIQ0002AA' });
    await prisma.payment.update({
      where: { id: a.id },
      data: { status: 'REJECTED', rejectionReason: 'TRX_NOT_FOUND' },
    });
    const b = await pay({ trxId: 'UNIQ0002AA' });
    await prisma.payment.update({ where: { id: b.id }, data: { status: 'REVERSED' } });
    const c = await pay({ trxId: 'UNIQ0002AA', userId: userB });
    expect(c.status).toBe('PENDING');
    expect(await prisma.payment.count({ where: { trxId: 'UNIQ0002AA' } })).toBe(3);
  });

  it('reopening a rejected payment while another holds the trxId is refused by the index (PRD I.4)', async () => {
    const old = await pay({ trxId: 'UNIQ0003AA' });
    await prisma.payment.update({ where: { id: old.id }, data: { status: 'REJECTED' } });
    await pay({ trxId: 'UNIQ0003AA', userId: userB });
    await expect(
      prisma.payment.update({ where: { id: old.id }, data: { status: 'PENDING' } }),
    ).rejects.toThrow(/payment_active_trx_unique|Unique constraint/);
  });

  it('exactly one of many simultaneous inserts of one trxId succeeds', async () => {
    const out = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) =>
        pay({ trxId: 'UNIQ0004AA', userId: i % 2 ? userA : userB }),
      ),
    );
    expect(out.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.payment.count({ where: { trxId: 'UNIQ0004AA' } })).toBe(1);
  });
});

describe('format checks', () => {
  it.each(['short', 'lowercase01', 'HAS-DASH01', 'WAYTOOLONGTRX1'])(
    'trxId %s is rejected',
    async (trxId) => {
      await expect(pay({ trxId })).rejects.toThrow(/trx_format/);
    },
  );
  it.each(['0171234567', '01212345678', '+8801712345678', '017123456789', 'abcdefghijk'])(
    'senderMsisdn %s is rejected',
    async (m) => {
      await expect(pay({ trxId: 'FMT00001AA', senderMsisdn: m })).rejects.toThrow(/msisdn_format/);
    },
  );
  it('a non-positive claimed amount is rejected', async () => {
    await expect(pay({ trxId: 'FMT00002AA', amountBdtClaimed: 0 })).rejects.toThrow(
      /payment_amounts_positive/,
    );
  });
});

describe('PaymentAuditLog is append-only (PRD I.7)', () => {
  it('accepts inserts and rejects UPDATE, DELETE and TRUNCATE, even for the table owner', async () => {
    const p = await pay({ trxId: 'AUD00001AA' });
    const id = uuidv7();
    await prisma.paymentAuditLog.create({
      data: { id, paymentId: p.id, action: 'SUBMITTED', actorId: userA },
    });
    await expect(
      prisma.paymentAuditLog.update({ where: { id }, data: { note: 'x' } }),
    ).rejects.toThrow(/append-only/);
    await expect(prisma.paymentAuditLog.delete({ where: { id } })).rejects.toThrow(/append-only/);
    await expect(prisma.$executeRaw`TRUNCATE "PaymentAuditLog"`).rejects.toThrow(/append-only/);
  });

  it('the app roles cannot UPDATE, DELETE or TRUNCATE it (REVOKE in 0016), only read and insert', async () => {
    // Checked here, on the normally migrated database. db-roles.int.test.ts re-applies 0007 (re-runnable by design),
    // whose blanket GRANT would hand UPDATE/DELETE back on every table that is not in its own REVOKE list.
    type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
    const asRole = (role: 'app_web' | 'app_worker', run: (tx: Tx) => Promise<unknown>) =>
      prisma.$transaction(async (tx) => {
        if (role === 'app_web') await tx.$executeRaw`SET LOCAL ROLE app_web`;
        else await tx.$executeRaw`SET LOCAL ROLE app_worker`;
        return run(tx);
      });
    for (const role of ['app_web', 'app_worker'] as const) {
      await expect(
        asRole(role, (tx) => tx.$executeRaw`UPDATE "PaymentAuditLog" SET "note" = 'x'`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asRole(role, (tx) => tx.$executeRaw`DELETE FROM "PaymentAuditLog"`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asRole(role, (tx) => tx.$executeRaw`TRUNCATE "PaymentAuditLog"`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asRole(role, (tx) => tx.$queryRaw`SELECT count(*) FROM "PaymentAuditLog"`),
      ).resolves.toBeDefined();
    }
  });

  it('only the six PRD actions are accepted', async () => {
    const p = await pay({ trxId: 'AUD00002AA' });
    await expect(
      prisma.paymentAuditLog.create({ data: { id: uuidv7(), paymentId: p.id, action: 'DELETED' } }),
    ).rejects.toThrow(/paymentaudit_action/);
  });
});

describe('plan rules', () => {
  it('Entitlement.paymentId is unique: one entitlement per payment', async () => {
    const p = await pay({ trxId: 'ENT00001AA', status: 'APPROVED' });
    const e = (extra: object) => ({
      id: uuidv7(),
      userId: userA,
      planId,
      source: 'PAYMENT' as const,
      paymentId: p.id,
      startsAt: new Date('2027-01-01T00:00:00Z'),
      endsAt: new Date('2027-07-01T00:00:00Z'),
      ...extra,
    });
    await prisma.entitlement.create({ data: e({}) });
    await expect(prisma.entitlement.create({ data: e({ id: uuidv7() }) })).rejects.toThrow(
      /Unique constraint/,
    );
  });

  it('an entitlement must end after it starts', async () => {
    await expect(
      prisma.entitlement.create({
        data: {
          id: uuidv7(),
          userId: userA,
          planId,
          source: 'ADMIN_GRANT',
          startsAt: new Date('2027-01-02T00:00:00Z'),
          endsAt: new Date('2027-01-01T00:00:00Z'),
        },
      }),
    ).rejects.toThrow(/entitlement_window/);
  });

  it('a plan code and price are validated', async () => {
    const base = {
      audience: 'STUDENT' as const,
      nameBn: 'প',
      nameEn: 'P',
      rank: 1,
      isFree: false,
      durationDays: 30,
    };
    await expect(
      prisma.plan.create({ data: { id: uuidv7(), code: 'lowercase', priceBdt: 10, ...base } }),
    ).rejects.toThrow(/plan_code_format/);
    await expect(
      prisma.plan.create({ data: { id: uuidv7(), code: 'NEGATIVE_PRICE', priceBdt: -1, ...base } }),
    ).rejects.toThrow(/plan_price_nonnegative/);
  });
});
