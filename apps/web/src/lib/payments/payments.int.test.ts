import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '@hsc/db';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { seedDefaultPlans, type SeededPlans } from '@/lib/plans/test-support';
import { loadCheckout } from './checkout';
import { loadMyPayments } from './history';
import { submitPayment, MAX_PENDING_PAYMENTS } from './submit';

// PRD I.3, I.5, D.10, N.4.1 (Fix #12) against real PostgreSQL: manual bKash submission rules, the partial unique index on
// (method, trxId) for PENDING/APPROVED only, concurrent submissions, idempotency, the unverified-email gate, the pending
// cap, and the student's own payment history.

let plans: SeededPlans;
let student: AuthUser;
let other: AuthUser;
let accountId: string;
const IP = 'a'.repeat(64);

const input = (over: Record<string, unknown> = {}) => ({
  planCode: 'STUDENT_PREMIUM_6M',
  senderMsisdn: '01712345678',
  trxId: '9BH2KX4LQ1',
  amountBdt: 499,
  ...over,
});
const send = (user: AuthUser, over: Record<string, unknown> = {}, key: string | null = null) =>
  submitPayment(prisma, user, input(over), { idempotencyKey: key, ipHash: IP });
const count = (where: object = {}) => prisma.payment.count({ where });
/** PaymentAuditLog is append-only: only the privileged test setting may clear it (the payments pin it by foreign key). */
const clearPayments = () =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    await tx.paymentAuditLog.deleteMany();
    await tx.entitlement.deleteMany();
    await tx.payment.deleteMany();
  });

beforeAll(async () => {
  await wipe();
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  other = await makeUser(prisma, { roles: ['STUDENT'] });
  await prisma.user.updateMany({
    where: { id: { in: [student.id, other.id] } },
    data: { emailVerified: true },
  });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await clearPayments();
  await prisma.paymentReceivingAccount.deleteMany();
  await prisma.user.updateMany({
    where: { id: { in: [student.id, other.id] } },
    data: { emailVerified: true },
  });
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  plans = await seedDefaultPlans(prisma); // fresh plans every test: several tests edit them
  accountId = uuidv7();
  await prisma.paymentReceivingAccount.create({
    data: {
      id: accountId,
      method: 'BKASH_SEND_MONEY',
      msisdn: '01700000001',
      label: 'test account',
    },
  });
});

describe('submitting a payment (PRD I.3)', () => {
  it('creates a PENDING payment, snapshots the price, normalises input, and writes SUBMITTED to the audit log', async () => {
    const r = await send(student, {
      senderMsisdn: '+৮৮০১৭১২-৩৪৫৬৭৮',
      trxId: ' 9bh2kx4lq1 ',
      amountBdt: '৪৯৯',
    });
    expect(r).toMatchObject({
      status: 201,
      body: {
        status: 'PENDING',
        planCode: 'STUDENT_PREMIUM_6M',
        amountBdt: 499,
        trxId: '9BH2KX4LQ1',
        created: true,
      },
    });
    const row = await prisma.payment.findFirstOrThrow({ where: { userId: student.id } });
    expect(row).toMatchObject({
      senderMsisdn: '01712345678',
      trxId: '9BH2KX4LQ1',
      priceBdtSnapshot: 499,
      receivingAccountId: accountId,
      ipHash: IP,
      status: 'PENDING',
    });
    const ref = await prisma.user.findUniqueOrThrow({
      where: { id: student.id },
      select: { referenceCode: true },
    });
    expect(row.userReferenceCode).toBe(ref.referenceCode);
    const audit = await prisma.paymentAuditLog.findMany({ where: { paymentId: row.id } });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'SUBMITTED', actorId: student.id });
  });

  it('records the price shown at submission, not a later price (PRD I.1)', async () => {
    await send(student);
    await prisma.plan.update({ where: { id: plans.m6.id }, data: { priceBdt: 999 } });
    const row = await prisma.payment.findFirstOrThrow({ where: { userId: student.id } });
    expect(row.priceBdtSnapshot).toBe(499);
  });

  it('rejects malformed fields with the field names (422) and writes nothing', async () => {
    expect(await send(student, { senderMsisdn: '0171' })).toMatchObject({
      status: 422,
      code: 'INVALID_FIELDS',
      fields: ['senderMsisdn'],
    });
    expect(await send(student, { trxId: 'bad!', amountBdt: 0 })).toMatchObject({
      status: 422,
      fields: ['trxId', 'amountBdt'],
    });
    expect(await count()).toBe(0);
  });

  it('a guest is 401, a user without the role is 403, a suspended user is 403', async () => {
    expect(
      await submitPayment(prisma, null, input(), { idempotencyKey: null, ipHash: null }),
    ).toMatchObject({ status: 401 });
    const staff = await makeUser(prisma, { roles: ['SUPER_ADMIN'] }); // C.0: Super Admin has no "Submit payment"
    expect(await send(staff)).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    await prisma.user.update({ where: { id: other.id }, data: { status: 'SUSPENDED' } });
    expect(await send({ ...other, status: 'ACTIVE' })).toMatchObject({ status: 403 });
    await prisma.user.update({ where: { id: other.id }, data: { status: 'ACTIVE' } });
  });

  it('an unverified email is 403 EMAIL_UNVERIFIED, read from the database (a stale session flag does not decide)', async () => {
    await prisma.user.update({ where: { id: student.id }, data: { emailVerified: false } });
    expect(await send({ ...student, emailVerified: true })).toMatchObject({
      status: 403,
      code: 'EMAIL_UNVERIFIED',
    });
    expect(await count()).toBe(0);
    await prisma.user.update({ where: { id: student.id }, data: { emailVerified: true } });
    expect((await send({ ...student, emailVerified: false })).status).toBe(201); // just verified: the fresh DB value wins
  });

  it('only a purchasable, ACTIVE, paid student plan can be bought (409 PLAN_UNAVAILABLE)', async () => {
    expect(await send(student, { planCode: 'STUDENT_FREE' })).toMatchObject({
      status: 409,
      code: 'PLAN_UNAVAILABLE',
    });
    expect(await send(student, { planCode: 'NO_SUCH_PLAN' })).toMatchObject({
      status: 409,
      code: 'PLAN_UNAVAILABLE',
    });
    await prisma.plan.update({ where: { id: plans.m1.id }, data: { status: 'RETIRED' } });
    expect(await send(student, { planCode: 'STUDENT_PREMIUM_1M' })).toMatchObject({
      status: 409,
      code: 'PLAN_UNAVAILABLE',
    });
    await prisma.plan.update({
      where: { id: plans.m1.id },
      data: { status: 'ACTIVE', isPurchasable: false },
    });
    expect(await send(student, { planCode: 'STUDENT_PREMIUM_1M' })).toMatchObject({ status: 409 });
  });

  it('with no active receiving account the answer is 503 PAYMENTS_UNAVAILABLE', async () => {
    await prisma.paymentReceivingAccount.updateMany({ data: { isActive: false } });
    expect(await send(student)).toMatchObject({ status: 503, code: 'PAYMENTS_UNAVAILABLE' });
    expect(await count()).toBe(0);
  });
});

describe('duplicate transaction ids (PRD I.5, Fix #12)', () => {
  it('another student cannot submit a trxId that is PENDING or APPROVED (409 DUPLICATE_TRX)', async () => {
    await send(student);
    expect(await send(other)).toMatchObject({ status: 409, code: 'DUPLICATE_TRX' });
    await prisma.payment.updateMany({ data: { status: 'APPROVED' } });
    expect(await send(other)).toMatchObject({ status: 409, code: 'DUPLICATE_TRX' });
    expect(await send(student)).toMatchObject({ status: 409, code: 'DUPLICATE_TRX' }); // own APPROVED is not "pending"
  });

  it('resubmitting my OWN pending trxId returns the same payment (200, created false), never a second row', async () => {
    const a = await send(student);
    const b = await send(student);
    expect(b).toMatchObject({ status: 200, body: { created: false } });
    expect(a.status === 201 && b.status === 200 && a.body.id === b.body.id).toBe(true);
    expect(await count({ userId: student.id })).toBe(1);
  });

  it('a REJECTED or REVERSED trxId may be submitted again (by anyone)', async () => {
    await send(student);
    await prisma.payment.updateMany({
      data: { status: 'REJECTED', rejectionReason: 'TRX_NOT_FOUND' },
    });
    expect((await send(student)).status).toBe(201);
    await prisma.payment.updateMany({ where: { status: 'PENDING' }, data: { status: 'REVERSED' } });
    expect((await send(other)).status).toBe(201);
    expect(await count()).toBe(3);
    expect(await count({ status: { in: ['PENDING', 'APPROVED'] } })).toBe(1);
  });

  it('two students racing for one trxId: exactly one insert wins, the other gets the duplicate message', async () => {
    for (let round = 0; round < 5; round++) {
      await clearPayments();
      const trxId = `RACE000${round}ZZ`;
      const out = await Promise.all([send(student, { trxId }), send(other, { trxId })]);
      expect(out.map((o) => o.status).sort()).toEqual([201, 409]);
      expect(await count({ trxId })).toBe(1);
    }
  });

  it('one student double-submitting the same trxId at once ends with ONE payment and no error', async () => {
    const out = await Promise.all([send(student), send(student), send(student)]);
    expect(out.every((o) => o.status === 201 || o.status === 200)).toBe(true);
    expect(await count({ userId: student.id })).toBe(1);
    expect(await prisma.paymentAuditLog.count()).toBe(1);
  });
});

describe('idempotency key and the pending cap (PRD I.3, I.5)', () => {
  it('the same Idempotency-Key returns the first payment even if the body differs; a key never crosses users', async () => {
    const key = uuidv7();
    const a = await send(student, {}, key);
    const b = await send(student, { trxId: 'OTHER000ID' }, key);
    expect(b).toMatchObject({ status: 200, body: { created: false } });
    expect(a.status === 201 && b.status === 200 && a.body.id === b.body.id).toBe(true);
    expect(await count()).toBe(1);
    expect(await send(other, { trxId: 'OTHER111ID' }, key)).toMatchObject({
      status: 400,
      code: 'BAD_REQUEST',
    });
    expect(await count()).toBe(1);
  });

  it(`a student can have at most ${MAX_PENDING_PAYMENTS} PENDING payments (409 PENDING_CAP); a decided one frees a slot`, async () => {
    for (let i = 0; i < MAX_PENDING_PAYMENTS; i++)
      expect((await send(student, { trxId: `CAP0000${i}XYZ` })).status).toBe(201);
    expect(await send(student, { trxId: 'CAP00009XYZ' })).toMatchObject({
      status: 409,
      code: 'PENDING_CAP',
    });
    expect((await send(other, { trxId: 'CAP00009XYZ' })).status).toBe(201); // the cap is per student
    await prisma.payment.updateMany({
      where: { userId: student.id, trxId: 'CAP00000XYZ' },
      data: { status: 'REJECTED' },
    });
    expect((await send(student, { trxId: 'CAP0001AAAA' })).status).toBe(201); // the rejected one freed a slot
    expect(await send(student, { trxId: 'CAP0002AAAA' })).toMatchObject({
      status: 409,
      code: 'PENDING_CAP',
    });
  });

  it('concurrent submissions at the cap never overshoot it (user row lock)', async () => {
    for (let i = 0; i < MAX_PENDING_PAYMENTS - 1; i++)
      await send(student, { trxId: `PRE0000${i}XYZ` });
    const out = await Promise.all(
      [1, 2, 3, 4].map((n) => send(student, { trxId: `RACE${n}0000QQ` })),
    );
    expect(out.filter((o) => o.status === 201)).toHaveLength(1);
    expect(await count({ userId: student.id, status: 'PENDING' })).toBe(MAX_PENDING_PAYMENTS);
  });
});

describe('STU-16 checkout data and STU-17 history', () => {
  it("checkout returns the plan, the active account, the student's own reference code and the DB email state", async () => {
    const r = await loadCheckout(prisma, student, 'STUDENT_PREMIUM_6M');
    const me = await prisma.user.findUniqueOrThrow({
      where: { id: student.id },
      select: { referenceCode: true },
    });
    expect(r).toMatchObject({
      status: 200,
      body: {
        plan: { code: 'STUDENT_PREMIUM_6M', priceBdt: 499 },
        account: { msisdn: '01700000001', label: 'test account' },
        referenceCode: me.referenceCode,
        emailVerified: true,
      },
    });
    await prisma.paymentReceivingAccount.updateMany({ data: { isActive: false } });
    expect(await loadCheckout(prisma, student, 'STUDENT_PREMIUM_6M')).toMatchObject({
      status: 200,
      body: { account: null },
    });
  });

  it('checkout: a free, retired, hidden or unknown plan is PLAN_UNAVAILABLE; a guest is 401', async () => {
    expect(await loadCheckout(prisma, student, 'STUDENT_FREE')).toMatchObject({ status: 409 });
    expect(await loadCheckout(prisma, student, 'NOPE')).toMatchObject({ status: 409 });
    await prisma.plan.update({ where: { id: plans.m6.id }, data: { status: 'HIDDEN' } });
    expect(await loadCheckout(prisma, student, 'STUDENT_PREMIUM_6M')).toMatchObject({
      status: 409,
    });
    expect(await loadCheckout(prisma, null, 'STUDENT_PREMIUM_6M')).toMatchObject({ status: 401 });
  });

  it('history lists only MY payments, newest first, with the reason, the entitlement end, and canRetry; no internal fields', async () => {
    await send(student, { trxId: 'HIST0001AAA' });
    await send(student, { trxId: 'HIST0002BBB', planCode: 'STUDENT_PREMIUM_1M', amountBdt: 149 });
    await send(other, { trxId: 'HIST0003CCC' });
    await prisma.payment.updateMany({
      where: { trxId: 'HIST0001AAA' },
      data: { status: 'REJECTED', rejectionReason: 'TRX_NOT_FOUND', rejectionNote: 'আইডি পাইনি' },
    });
    const ends = new Date('2027-02-01T00:00:00Z');
    const approved = await prisma.payment.update({
      where: {
        id: (await prisma.payment.findFirstOrThrow({ where: { trxId: 'HIST0002BBB' } })).id,
      },
      data: { status: 'APPROVED' },
    });
    await prisma.entitlement.create({
      data: {
        id: uuidv7(),
        userId: student.id,
        planId: plans.m1.id,
        source: 'PAYMENT',
        paymentId: approved.id,
        startsAt: new Date('2027-01-01T00:00:00Z'),
        endsAt: ends,
      },
    });
    const r = await loadMyPayments(prisma, student);
    if (r.status !== 200) throw new Error('history');
    expect(r.body.items.map((i) => i.trxId)).toEqual(['HIST0002BBB', 'HIST0001AAA']);
    expect(r.body.items[0]).toMatchObject({
      status: 'APPROVED',
      entitlementEndsAt: ends.toISOString(),
      canRetry: false,
    });
    expect(r.body.items[1]).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'TRX_NOT_FOUND',
      rejectionNote: 'আইডি পাইনি',
      canRetry: true,
    });
    expect(JSON.stringify(r.body)).not.toMatch(
      /ipHash|senderMsisdn|receivingAccount|reviewedBy|msisdn|01712345678/,
    );
    expect(await loadMyPayments(prisma, null)).toMatchObject({ status: 401 });
  });

  it('history is keyset-paginated (20 a page) and a bad cursor is 400', async () => {
    const rows = Array.from({ length: 23 }, (_, i) => ({
      id: uuidv7(),
      userId: student.id,
      planId: plans.m1.id,
      method: 'BKASH_SEND_MONEY' as const,
      receivingAccountId: accountId,
      priceBdtSnapshot: 149,
      amountBdtClaimed: 149,
      senderMsisdn: '01712345678',
      trxId: `PAGE${String(i).padStart(4, '0')}ZZ`,
      userReferenceCode: 'ABCDEF',
      status: 'REJECTED' as const,
      rejectionReason: 'OTHER' as const,
      submittedAt: new Date(Date.UTC(2027, 0, 1, 0, i)),
    }));
    await prisma.payment.createMany({ data: rows });
    const p1 = await loadMyPayments(prisma, student);
    if (p1.status !== 200 || !p1.body.nextCursor) throw new Error('page 1');
    expect(p1.body.items).toHaveLength(20);
    const p2 = await loadMyPayments(prisma, student, p1.body.nextCursor);
    if (p2.status !== 200) throw new Error('page 2');
    expect(p2.body.items).toHaveLength(3);
    expect(p2.body.nextCursor).toBeNull();
    expect(new Set([...p1.body.items, ...p2.body.items].map((i) => i.id)).size).toBe(23);
    expect(await loadMyPayments(prisma, student, 'not-a-cursor')).toMatchObject({ status: 400 });
  });
});

describe('first-time-only offers (P2-S10a)', () => {
  const OFFER = 'STUDENT_PREMIUM_1M';
  const offer = (over: Record<string, unknown> = {}) => ({
    planCode: OFFER,
    senderMsisdn: '01712345678',
    trxId: '9BH2KX4LQ1',
    amountBdt: 149,
    ...over,
  });
  const submit = (user: AuthUser, over: Record<string, unknown> = {}, key: string | null = null) =>
    submitPayment(prisma, user, offer(over), { idempotencyKey: key, ipHash: IP });
  const makeOffer = () =>
    prisma.plan.update({
      where: { code: OFFER },
      data: { firstTimeOnly: true, compareAtPriceBdt: 199, promoBadgeBn: 'লঞ্চ অফার' },
    });
  const setStatus = (id: string, status: 'APPROVED' | 'REVERSED') =>
    prisma.payment.update({ where: { id }, data: { status } });

  it('a student who never paid can buy it; one who has an APPROVED payment cannot, at checkout or on submit', async () => {
    await makeOffer();
    expect(await loadCheckout(prisma, student, OFFER)).toMatchObject({ status: 200 });
    const first = await submit(student);
    expect(first).toMatchObject({ status: 201 });
    const paymentId = (first as { body: { id: string } }).body.id;
    await setStatus(paymentId, 'APPROVED');
    expect(await loadCheckout(prisma, student, OFFER)).toEqual({
      status: 409,
      code: 'FIRST_TIME_ONLY',
    });
    expect(await submit(student, { trxId: '8XY2KX4LQ2' })).toEqual({
      status: 409,
      code: 'FIRST_TIME_ONLY',
    });
    expect(await count({ userId: student.id })).toBe(1); // the refused submit stored nothing
    // another student is unaffected, and so is a plan that is not a first-time offer
    expect(await submit(other, { trxId: '7AB2KX4LQ3' })).toMatchObject({ status: 201 });
    expect(
      await submit(student, {
        planCode: 'STUDENT_PREMIUM_6M',
        amountBdt: 499,
        trxId: '6CD2KX4LQ4',
      }),
    ).toMatchObject({
      status: 201,
    });
  });

  it('any prior paid entitlement counts even without a payment row, and so does a REVERSED payment; a free grant does not', async () => {
    await makeOffer();
    const granted = await makeUser(prisma, { roles: ['STUDENT'] });
    await prisma.user.update({ where: { id: granted.id }, data: { emailVerified: true } });
    await prisma.entitlement.create({
      data: {
        id: uuidv7(),
        userId: granted.id,
        planId: plans.m6.id,
        source: 'ADMIN_GRANT',
        startsAt: new Date(Date.now() - 1000),
        endsAt: new Date(Date.now() + 86_400_000),
      },
    });
    expect(await submit(granted)).toMatchObject({ status: 201 }); // a gift is not a purchase

    const paid = await makeUser(prisma, { roles: ['STUDENT'] });
    await prisma.user.update({ where: { id: paid.id }, data: { emailVerified: true } });
    await prisma.entitlement.create({
      data: {
        id: uuidv7(),
        userId: paid.id,
        planId: plans.m6.id,
        source: 'PAYMENT',
        startsAt: new Date(Date.now() - 1000),
        endsAt: new Date(Date.now() + 86_400_000),
      },
    });
    expect(await submit(paid, { trxId: '5EF2KX4LQ5' })).toEqual({
      status: 409,
      code: 'FIRST_TIME_ONLY',
    });

    const reversed = await makeUser(prisma, { roles: ['STUDENT'] });
    await prisma.user.update({ where: { id: reversed.id }, data: { emailVerified: true } });
    const old = await submit(reversed, {
      planCode: 'STUDENT_PREMIUM_6M',
      amountBdt: 499,
      trxId: '4GH2KX4LQ6',
    });
    await setStatus((old as { body: { id: string } }).body.id, 'REVERSED');
    // a refund does not make the student a first-time buyer again
    expect(await submit(reversed, { trxId: '3JK2KX4LQ7' })).toEqual({
      status: 409,
      code: 'FIRST_TIME_ONLY',
    });
  });

  it('one first-time payment waits for review at a time; the same pending transaction can still be resent', async () => {
    await makeOffer();
    const a = await submit(student, {}, null);
    expect(a).toMatchObject({ status: 201 });
    expect(await submit(student, { trxId: '2LM2KX4LQ8' })).toEqual({
      status: 409,
      code: 'FIRST_TIME_PENDING',
    });
    expect(await loadCheckout(prisma, student, OFFER)).toEqual({
      status: 409,
      code: 'FIRST_TIME_PENDING',
    });
    // resubmitting my own pending transaction id answers with that payment, not an error
    expect(await submit(student)).toMatchObject({ status: 200, body: { created: false } });
    expect(await count({ userId: student.id })).toBe(1);
  });

  it('concurrent first-time submissions of two transaction ids create one payment', async () => {
    await makeOffer();
    const out = await Promise.all([
      submit(student, { trxId: 'AAAA2222BB' }),
      submit(student, { trxId: 'CCCC3333DD' }),
      submit(student, { trxId: 'EEEE4444FF' }),
    ]);
    expect(out.filter((o) => o.status === 201)).toHaveLength(1);
    expect(await count({ userId: student.id })).toBe(1);
  });

  it('a plan without the flag is unaffected by anything above', async () => {
    const paid = await submit(student, { planCode: 'STUDENT_PREMIUM_6M', amountBdt: 499 });
    await setStatus((paid as { body: { id: string } }).body.id, 'APPROVED');
    expect(await loadCheckout(prisma, student, OFFER)).toMatchObject({ status: 200 });
    expect(await submit(student, { trxId: '1NP2KX4LQ9' })).toMatchObject({ status: 201 });
  });
});
