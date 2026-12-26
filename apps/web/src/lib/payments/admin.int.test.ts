import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, generateReferenceCode, type Role } from '@hsc/db';
import type { EmailJob } from '@hsc/runtime';
import type { ActorContext } from '@/lib/auth/actions';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { getEffectivePlan, getEffectivePlanCached } from '@/lib/plans/effective';
import {
  createAccount,
  createPlan,
  grantEntitlement,
  listAccounts,
  revokeEntitlement,
  updateAccount,
  updatePlan,
} from '@/lib/plans/admin';
import { seedDefaultPlans, type SeededPlans } from '@/lib/plans/test-support';
import { listNotices } from '@/lib/notices/notices';
import {
  approvePayment,
  editPendingPayment,
  rejectPayment,
  reopenPayment,
  reversePayment,
} from './admin';
import { getPaymentDetail, listPayments, maskMsisdn } from './admin-queries';

// PRD I.4, I.6, I.7, D.10, N.4.1 (Fixes #12, #13, #18) against real PostgreSQL: the approval race, the reopen conflict,
// cache invalidation on the next request, the underpayment override, a failing mail queue, and who may do any of it.

let plans: SeededPlans;
let admin: ActorContext;
let student: AuthUser & { email: string };
let other: AuthUser & { email: string };
let accountId: string;
let seq = 0;

const ctx = (user: AuthUser): ActorContext => ({ user, ipHash: null });
const NOW = new Date('2027-01-10T04:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

async function pay(
  over: {
    userId?: string;
    planId?: string;
    status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVERSED';
    claimed?: number;
    price?: number;
    trxId?: string;
  } = {},
): Promise<string> {
  const id = uuidv7();
  seq += 1;
  await prisma.payment.create({
    data: {
      id,
      userId: over.userId ?? student.id,
      planId: over.planId ?? plans.m6.id,
      method: 'BKASH_SEND_MONEY',
      receivingAccountId: accountId,
      priceBdtSnapshot: over.price ?? 499,
      amountBdtClaimed: over.claimed ?? 499,
      senderMsisdn: '01712345678',
      trxId: over.trxId ?? `TRX${String(seq).padStart(7, '0')}`,
      userReferenceCode: generateReferenceCode(),
      status: over.status ?? 'PENDING',
      submittedAt: new Date(NOW.getTime() + seq * 1000),
    },
    select: { id: true },
  });
  return id;
}

const clearAll = () =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    await tx.noticeRead.deleteMany();
    await tx.notice.deleteMany();
    await tx.paymentAuditLog.deleteMany();
    await tx.entitlement.deleteMany();
    await tx.payment.deleteMany();
  });

beforeAll(async () => {
  await wipe();
  admin = ctx(await makeUser(prisma, { roles: ['ADMIN'] }));
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  other = await makeUser(prisma, { roles: ['STUDENT'] });
});
afterAll(async () => {
  await clearAll();
  await prisma.paymentReceivingAccount.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await clearAll();
  await prisma.paymentReceivingAccount.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.user.updateMany({
    where: { id: { in: [student.id, other.id] } },
    data: { emailVerified: true },
  });
  plans = await seedDefaultPlans(prisma);
  accountId = uuidv7();
  await prisma.paymentReceivingAccount.create({
    data: { id: accountId, method: 'BKASH_SEND_MONEY', msisdn: '01700000001', label: 'test' },
  });
});

const entCount = (userId = student.id) => prisma.entitlement.count({ where: { userId } });
const audit = (paymentId: string) =>
  prisma.paymentAuditLog.findMany({ where: { paymentId }, orderBy: { createdAt: 'asc' } });

describe('approve (PRD I.4, I.6, D.10)', () => {
  it('creates one entitlement, sets APPROVED with the reviewer, audits, and notifies the student', async () => {
    const id = await pay();
    const r = await approvePayment(
      prisma,
      admin,
      id,
      {},
      { now: () => NOW, enqueueEmail: async () => undefined },
    );
    expect(r.ok).toBe(true);
    const p = await prisma.payment.findUniqueOrThrow({ where: { id } });
    expect(p).toMatchObject({
      status: 'APPROVED',
      reviewedById: admin.user.id,
      approvalOverrideNote: null,
    });
    const e = await prisma.entitlement.findUniqueOrThrow({ where: { paymentId: id } });
    expect(e).toMatchObject({
      source: 'PAYMENT',
      status: 'ACTIVE',
      userId: student.id,
      planId: plans.m6.id,
    });
    expect(e.endsAt.getTime() - e.startsAt.getTime()).toBe(180 * 86_400_000);
    expect((await audit(id)).map((a) => a.action)).toEqual(['APPROVED']);
    // The in-app notice reaches this student and nobody else.
    const mine = await listNotices(prisma, student, NOW);
    const theirs = await listNotices(prisma, other, NOW);
    expect(mine.status === 200 && mine.body.items.map((n) => n.title)).toEqual([
      'পেমেন্ট অনুমোদিত হয়েছে',
    ]);
    expect(theirs.status === 200 && theirs.body.items).toEqual([]);
  });

  it('two concurrent approvals of one payment create exactly ONE entitlement (PRD I.4, N.4.1)', async () => {
    const id = await pay();
    const results = await Promise.all([
      approvePayment(prisma, admin, id, {}, { enqueueEmail: async () => undefined }),
      approvePayment(
        prisma,
        ctx(await makeUser(prisma, { roles: ['SUPER_ADMIN'] })),
        id,
        {},
        { enqueueEmail: async () => undefined },
      ),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const lost = results.find((r) => !r.ok);
    expect(lost).toMatchObject({ ok: false, status: 409, code: 'ALREADY_APPROVED' });
    expect(await entCount()).toBe(1);
    expect(await prisma.notice.count({ where: { audienceUserId: student.id } })).toBe(1);
    expect((await audit(id)).filter((a) => a.action === 'APPROVED')).toHaveLength(1);
  });

  it('two payments of one student approved at the same moment STACK instead of overlapping', async () => {
    const a = await pay({ planId: plans.m1.id, price: 149, claimed: 149 });
    const b = await pay({ planId: plans.m1.id, price: 149, claimed: 149 });
    const rs = await Promise.all([
      approvePayment(prisma, admin, a, {}, { now: () => NOW, enqueueEmail: async () => undefined }),
      approvePayment(prisma, admin, b, {}, { now: () => NOW, enqueueEmail: async () => undefined }),
    ]);
    expect(rs.every((r) => r.ok)).toBe(true);
    const ents = await prisma.entitlement.findMany({
      where: { userId: student.id },
      orderBy: { startsAt: 'asc' },
    });
    expect(ents).toHaveLength(2);
    expect(ents[1]?.startsAt.getTime()).toBe(ents[0]?.endsAt.getTime());
  });

  it('only a PENDING payment can be approved; a rejected one answers NOT_PENDING', async () => {
    const id = await pay({ status: 'REJECTED' });
    expect(await approvePayment(prisma, admin, id, {})).toMatchObject({
      ok: false,
      status: 409,
      code: 'NOT_PENDING',
    });
    expect(await approvePayment(prisma, admin, uuidv7(), {})).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(await entCount()).toBe(0);
  });

  it('claimed below expected needs a non-empty override reason (PRD I.4); claimed at or above does not', async () => {
    const low = await pay({ claimed: 400 });
    for (const bad of [{}, { overrideReason: '' }, { overrideReason: '   ' }])
      expect(await approvePayment(prisma, admin, low, bad)).toMatchObject({
        ok: false,
        status: 422,
        code: 'OVERRIDE_REQUIRED',
      });
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: low } })).status).toBe('PENDING');
    expect(await entCount()).toBe(0);

    const r = await approvePayment(
      prisma,
      admin,
      low,
      { overrideReason: ' ৳৯৯ ছাড় দিয়েছি ' },
      { enqueueEmail: async () => undefined },
    );
    expect(r.ok).toBe(true);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: low } })).toMatchObject({
      status: 'APPROVED',
      approvalOverrideNote: '৳৯৯ ছাড় দিয়েছি',
    });
    expect((await audit(low)).find((a) => a.action === 'APPROVED')?.note).toBe('৳৯৯ ছাড় দিয়েছি');

    const over = await pay({ claimed: 600 });
    expect(
      (await approvePayment(prisma, admin, over, {}, { enqueueEmail: async () => undefined })).ok,
    ).toBe(true);
  });

  it('a fixed-end plan whose end has passed blocks approval with FIXED_END_PASSED and changes nothing', async () => {
    const fixed = await prisma.plan.create({
      data: {
        id: uuidv7(),
        code: 'STUDENT_HSC_OLD',
        audience: 'STUDENT',
        nameBn: 'পুরোনো',
        nameEn: 'Old',
        priceBdt: 799,
        fixedEndAt: new Date('2020-01-01T00:00:00Z'),
        rank: 2,
        isPurchasable: true,
      },
    });
    const id = await pay({ planId: fixed.id, price: 799, claimed: 799 });
    expect(await approvePayment(prisma, admin, id, {})).toMatchObject({
      ok: false,
      status: 409,
      code: 'FIXED_END_PASSED',
    });
    expect((await prisma.payment.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
    expect(await entCount()).toBe(0);
  });
});

describe('the mail queue never blocks a decision (PRD I.4, Fix #18)', () => {
  it('approval succeeds when the enqueue function throws', async () => {
    const id = await pay();
    const r = await approvePayment(
      prisma,
      admin,
      id,
      {},
      {
        enqueueEmail: async () => {
          throw new Error('queue down');
        },
      },
    );
    expect(r.ok).toBe(true);
    expect(await entCount()).toBe(1);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id } })).status).toBe('APPROVED');
  });

  it('queues a payment-status email only for a verified address, after the commit, without a link or transaction id', async () => {
    const sent: EmailJob[] = [];
    const spy = async (j: EmailJob) => void sent.push(j);
    await approvePayment(prisma, admin, await pay(), {}, { enqueueEmail: spy });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      kind: 'payment-status',
      outcome: 'APPROVED',
      to: student.email,
    });
    expect(JSON.stringify(sent[0])).not.toMatch(/TRX|http/);

    await prisma.user.update({ where: { id: other.id }, data: { emailVerified: false } });
    await rejectPayment(
      prisma,
      admin,
      await pay({ userId: other.id }),
      { reason: 'DUPLICATE' },
      { enqueueEmail: spy },
    );
    expect(sent).toHaveLength(1); // unverified: in-app notice only
    expect(await prisma.notice.count({ where: { audienceUserId: other.id } })).toBe(1);
  });

  it('a failed approval queues nothing', async () => {
    const sent: EmailJob[] = [];
    await approvePayment(
      prisma,
      admin,
      await pay({ claimed: 1 }),
      {},
      { enqueueEmail: async (j) => void sent.push(j) },
    );
    expect(sent).toEqual([]);
  });
});

describe('reject, edit, reopen (PRD I.4, Fix #12)', () => {
  it('reject records reason and note, audits, notifies; "other" needs a note; only PENDING', async () => {
    const id = await pay();
    expect(await rejectPayment(prisma, admin, id, { reason: 'OTHER' })).toMatchObject({
      ok: false,
      status: 422,
      code: 'NOTE_REQUIRED',
    });
    expect(await rejectPayment(prisma, admin, id, { reason: 'NOPE' })).toMatchObject({
      ok: false,
      status: 400,
    });
    const r = await rejectPayment(
      prisma,
      admin,
      id,
      { reason: 'AMOUNT_MISMATCH', note: 'কম পাঠিয়েছ' },
      { enqueueEmail: async () => undefined },
    );
    expect(r.ok).toBe(true);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: 'REJECTED',
      rejectionReason: 'AMOUNT_MISMATCH',
      rejectionNote: 'কম পাঠিয়েছ',
      reviewedById: admin.user.id,
    });
    expect((await audit(id)).map((a) => a.action)).toEqual(['REJECTED']);
    expect(await rejectPayment(prisma, admin, id, { reason: 'DUPLICATE' })).toMatchObject({
      ok: false,
      status: 409,
      code: 'NOT_PENDING',
    });
    expect(await entCount()).toBe(0);
  });

  it('edit changes plan and amount of a PENDING payment only, with before/after in the audit', async () => {
    const id = await pay({ planId: plans.m6.id, price: 499, claimed: 499 });
    expect(await editPendingPayment(prisma, admin, id, {})).toMatchObject({
      ok: false,
      status: 422,
      code: 'NO_CHANGE',
    });
    expect(await editPendingPayment(prisma, admin, id, { planCode: 'STUDENT_FREE' })).toMatchObject(
      { ok: false, status: 422, code: 'INVALID_PLAN' },
    );
    const r = await editPendingPayment(prisma, admin, id, {
      planCode: 'STUDENT_PREMIUM_1M',
      amountBdtClaimed: 149,
      note: 'টাইপো',
    });
    expect(r.ok).toBe(true);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id } })).toMatchObject({
      planId: plans.m1.id,
      priceBdtSnapshot: 149,
      amountBdtClaimed: 149,
    });
    const a = (await audit(id)).find((x) => x.action === 'EDITED');
    expect(a?.before).toMatchObject({
      planCode: 'STUDENT_PREMIUM_6M',
      priceBdtSnapshot: 499,
      amountBdtClaimed: 499,
    });
    expect(a?.after).toMatchObject({
      planCode: 'STUDENT_PREMIUM_1M',
      priceBdtSnapshot: 149,
      amountBdtClaimed: 149,
    });
    expect(a?.note).toBe('টাইপো');
    const done = await pay({ status: 'APPROVED' });
    expect(await editPendingPayment(prisma, admin, done, { amountBdtClaimed: 1 })).toMatchObject({
      ok: false,
      status: 409,
      code: 'NOT_PENDING',
    });
  });

  it('reopen turns REJECTED back into PENDING and clears the rejection fields', async () => {
    const id = await pay();
    await rejectPayment(
      prisma,
      admin,
      id,
      { reason: 'TRX_NOT_FOUND', note: 'নেই' },
      { enqueueEmail: async () => undefined },
    );
    expect((await reopenPayment(prisma, admin, id, {})).ok).toBe(true);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: 'PENDING',
      rejectionReason: null,
      rejectionNote: null,
      reviewedById: null,
      reviewedAt: null,
    });
    expect((await audit(id)).map((a) => a.action)).toEqual(['REJECTED', 'REOPENED']);
    expect(await reopenPayment(prisma, admin, id, {})).toMatchObject({
      ok: false,
      status: 409,
      code: 'NOT_REJECTED',
    });
  });

  it("reopen fails cleanly with 409 + the holder's id when another PENDING payment holds the trxId", async () => {
    const old = await pay({ status: 'REJECTED', trxId: 'DUPTRX0001' });
    const held = await pay({ userId: other.id, status: 'PENDING', trxId: 'DUPTRX0001' }); // allowed: the old one is REJECTED
    const r = await reopenPayment(prisma, admin, old, {});
    expect(r).toMatchObject({ ok: false, status: 409, code: 'TRX_HELD', heldPaymentId: held });
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: old } })).status).toBe(
      'REJECTED',
    );
    expect(await audit(old)).toEqual([]); // the rolled-back transaction left no audit row

    // Same when the holder is APPROVED.
    await prisma.payment.update({ where: { id: held }, data: { status: 'APPROVED' } });
    expect(await reopenPayment(prisma, admin, old, {})).toMatchObject({
      ok: false,
      code: 'TRX_HELD',
      heldPaymentId: held,
    });
    // Once the holder is rejected too, the reopen goes through.
    await prisma.payment.update({ where: { id: held }, data: { status: 'REJECTED' } });
    expect((await reopenPayment(prisma, admin, old, {})).ok).toBe(true);
  });
});

describe('reverse (PRD I.4) and cache invalidation on the next request (PRD I.6)', () => {
  it('approve activates Premium on the very next cached read; reverse revokes it just as fast', async () => {
    expect((await getEffectivePlanCached(prisma, student.id)).isFree).toBe(true); // primes the 60 s display cache
    const id = await pay();
    await approvePayment(prisma, admin, id, {}, { enqueueEmail: async () => undefined });
    const after = await getEffectivePlanCached(prisma, student.id);
    expect(after).toMatchObject({ isFree: false, code: 'STUDENT_PREMIUM_6M' });

    expect(await reversePayment(prisma, admin, id, { reason: '' })).toMatchObject({
      ok: false,
      status: 400,
    });
    const r = await reversePayment(
      prisma,
      admin,
      id,
      { reason: 'ফ্রড' },
      { enqueueEmail: async () => undefined },
    );
    expect(r.ok).toBe(true);
    expect((await getEffectivePlanCached(prisma, student.id)).isFree).toBe(true);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: 'REVERSED',
    });
    expect(await prisma.entitlement.findUniqueOrThrow({ where: { paymentId: id } })).toMatchObject({
      status: 'REVOKED',
      revokedReason: 'ফ্রড',
    });
    expect((await audit(id)).map((a) => a.action)).toEqual(['APPROVED', 'REVERSED']);
    expect(await reversePayment(prisma, admin, id, { reason: 'x' })).toMatchObject({
      ok: false,
      status: 409,
      code: 'NOT_APPROVED',
    });
  });

  it("reverse leaves the student's other entitlements alone, and frees the trxId for a new submission", async () => {
    const a = await pay({ trxId: 'REVTRX0001' });
    await approvePayment(
      prisma,
      admin,
      a,
      {},
      { now: () => NOW, enqueueEmail: async () => undefined },
    );
    const b = await pay({ planId: plans.m1.id, price: 149, claimed: 149 });
    await approvePayment(
      prisma,
      admin,
      b,
      {},
      { now: () => NOW, enqueueEmail: async () => undefined },
    );
    await reversePayment(
      prisma,
      admin,
      a,
      { reason: 'refund' },
      { enqueueEmail: async () => undefined },
    );
    const eb = await prisma.entitlement.findUniqueOrThrow({ where: { paymentId: b } });
    expect(eb.status).toBe('ACTIVE');
    await expect(pay({ trxId: 'REVTRX0001' })).resolves.toBeTruthy();
  });

  it('manual grant and revoke take effect on the next cached read and are audited with their reason', async () => {
    expect((await getEffectivePlanCached(prisma, student.id)).isFree).toBe(true);
    const g = await grantEntitlement(
      prisma,
      admin,
      student.id,
      { planCode: 'STUDENT_PREMIUM_1M', reason: 'পুরস্কার' },
      NOW,
    );
    expect(g.ok).toBe(true);
    if (!g.ok) return;
    expect((await getEffectivePlanCached(prisma, student.id, NOW)).code).toBe('STUDENT_PREMIUM_1M');
    expect(
      await prisma.entitlement.findUniqueOrThrow({ where: { id: g.entitlementId } }),
    ).toMatchObject({
      source: 'ADMIN_GRANT',
      createdById: admin.user.id,
      paymentId: null,
    });
    const grantAudit = await prisma.auditLog.findFirst({
      where: { entityId: g.entitlementId, action: 'entitlement.grant' },
    });
    expect(grantAudit?.after).toMatchObject({ reason: 'পুরস্কার', planCode: 'STUDENT_PREMIUM_1M' });

    expect(await revokeEntitlement(prisma, admin, g.entitlementId, { reason: '' })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect((await revokeEntitlement(prisma, admin, g.entitlementId, { reason: 'ভুল' })).ok).toBe(
      true,
    );
    expect((await getEffectivePlanCached(prisma, student.id, NOW)).isFree).toBe(true);
    expect(
      await revokeEntitlement(prisma, admin, g.entitlementId, { reason: 'আবার' }),
    ).toMatchObject({ ok: false, status: 409, code: 'ALREADY_REVOKED' });
    expect(await revokeEntitlement(prisma, admin, uuidv7(), { reason: 'x' })).toMatchObject({
      ok: false,
      status: 404,
    });
  });

  it('grant validates: unknown user, free/retired plan, one-sided or backwards window', async () => {
    const base = { planCode: 'STUDENT_PREMIUM_1M', reason: 'r' };
    expect(await grantEntitlement(prisma, admin, uuidv7(), base)).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(
      await grantEntitlement(prisma, admin, student.id, { ...base, planCode: 'STUDENT_FREE' }),
    ).toMatchObject({ ok: false, code: 'INVALID_PLAN' });
    expect(
      await grantEntitlement(prisma, admin, student.id, {
        ...base,
        startsAt: day(0).toISOString(),
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_WINDOW' });
    expect(
      await grantEntitlement(prisma, admin, student.id, {
        ...base,
        startsAt: day(5).toISOString(),
        endsAt: day(1).toISOString(),
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_WINDOW' });
    expect(
      await grantEntitlement(prisma, admin, student.id, { ...base, reason: '  ' }),
    ).toMatchObject({ ok: false, status: 400 });
    expect(await entCount()).toBe(0);
  });

  it('getEffectivePlan (the database authority) agrees right after a commit', async () => {
    await approvePayment(prisma, admin, await pay(), {}, { enqueueEmail: async () => undefined });
    expect((await getEffectivePlan(prisma, student.id)).isFree).toBe(false);
  });
});

describe('who may do what (PRD C.0, B.1 criterion 9)', () => {
  const denied: Role[][] = [['STUDENT'], ['TEACHER'], ['CONTENT_EDITOR'], ['CONTENT_ADMIN']];
  it.each(denied)(
    '%s gets 403 from every command and read, and nothing changes',
    async (...roles) => {
      const actor = ctx(await makeUser(prisma, { roles }));
      const id = await pay();
      const rejected = await pay({ status: 'REJECTED' });
      const results = [
        await approvePayment(prisma, actor, id, {}),
        await rejectPayment(prisma, actor, id, { reason: 'DUPLICATE' }),
        await editPendingPayment(prisma, actor, id, { amountBdtClaimed: 5 }),
        await reopenPayment(prisma, actor, rejected, {}),
        await reversePayment(prisma, actor, id, { reason: 'x' }),
        await grantEntitlement(prisma, actor, student.id, {
          planCode: 'STUDENT_PREMIUM_1M',
          reason: 'x',
        }),
        await revokeEntitlement(prisma, actor, uuidv7(), { reason: 'x' }),
        await createPlan(prisma, actor, {}),
        await updatePlan(prisma, actor, plans.m1.id, { priceBdt: 1 }),
        await createAccount(prisma, actor, { msisdn: '01711111111', label: 'x', isActive: true }),
        await updateAccount(prisma, actor, accountId, { isActive: false }),
        await listAccounts(prisma, actor),
      ];
      for (const r of results)
        expect(r).toMatchObject({ ok: false, status: 403, code: 'FORBIDDEN' });
      expect(await listPayments(prisma, actor.user, {})).toMatchObject({ status: 403 });
      expect(await getPaymentDetail(prisma, actor.user, id)).toMatchObject({ status: 403 });
      expect(await listPayments(prisma, null, {})).toMatchObject({ status: 401 });
      expect(await prisma.payment.findUniqueOrThrow({ where: { id } })).toMatchObject({
        status: 'PENDING',
        amountBdtClaimed: 499,
      });
      expect(await entCount()).toBe(0);
      expect((await prisma.plan.findUniqueOrThrow({ where: { id: plans.m1.id } })).priceBdt).toBe(
        149,
      );
      expect(
        (await prisma.paymentReceivingAccount.findUniqueOrThrow({ where: { id: accountId } }))
          .isActive,
      ).toBe(true);
    },
  );

  it('Admin and Super Admin are allowed', async () => {
    const sa = ctx(await makeUser(prisma, { roles: ['SUPER_ADMIN'] }));
    expect(
      (
        await rejectPayment(
          prisma,
          sa,
          await pay(),
          { reason: 'DUPLICATE' },
          { enqueueEmail: async () => undefined },
        )
      ).ok,
    ).toBe(true);
    expect(await listPayments(prisma, admin.user, {})).toMatchObject({ status: 200 });
  });
});

describe('list and detail (ADM-15, ADM-16, PRD I.4, I.10)', () => {
  it('masks the sender in the list, shows it in full on the detail, sorts the queue oldest first, and filters', async () => {
    const first = await pay({ trxId: 'AAAA00001' });
    const second = await pay({ trxId: 'BBBB00002', claimed: 400 });
    const rejected = await pay({ trxId: 'CCCC00003', status: 'REJECTED' });
    const q = await listPayments(prisma, admin.user, { status: 'PENDING' });
    if (q.status !== 200) throw new Error('expected 200');
    expect(q.body.items.map((i) => i.id)).toEqual([first, second]); // oldest first
    expect(q.body.items[0]?.senderMasked).toBe('017••••5678');
    expect(JSON.stringify(q.body)).not.toContain('01712345678');
    expect(q.body.items[1]).toMatchObject({
      expectedBdt: 499,
      claimedBdt: 400,
      differenceBdt: -99,
    });

    const all = await listPayments(prisma, admin.user, {});
    expect(all.status === 200 && all.body.items.map((i) => i.id)).toEqual([
      rejected,
      second,
      first,
    ]); // history: newest first
    for (const [needle, want] of [
      ['bbbb', second],
      [student.email.slice(0, 12), null],
      ['01712345678', null],
    ] as const) {
      const r = await listPayments(prisma, admin.user, { q: needle });
      expect(
        r.status === 200 &&
          (want ? r.body.items.map((i) => i.id).includes(want) : r.body.items.length > 0),
        needle,
      ).toBe(true);
    }
    const ref = await prisma.payment.findUniqueOrThrow({
      where: { id: first },
      select: { userReferenceCode: true },
    });
    const byRef = await listPayments(prisma, admin.user, {
      q: ref.userReferenceCode.toLowerCase(),
    });
    expect(byRef.status === 200 && byRef.body.items.length).toBeGreaterThan(0);

    const d = await getPaymentDetail(prisma, admin.user, first);
    expect(d.status === 200 && d.body.senderMsisdn).toBe('01712345678');
    expect(await getPaymentDetail(prisma, admin.user, uuidv7())).toMatchObject({ status: 404 });
  });

  it('cursor pagination walks every row once, and flags a trxId rejected before', async () => {
    await pay({ trxId: 'SAMETRX001', status: 'REJECTED' });
    for (let i = 0; i < 4; i++) await pay({ trxId: i === 0 ? 'SAMETRX001' : `PAGETRX00${i}` });
    const seen: string[] = [];
    let cursor: string | undefined;
    let flagged = 0;
    for (let guard = 0; guard < 5; guard++) {
      const r = await listPayments(prisma, admin.user, {
        status: 'PENDING',
        limit: 2,
        ...(cursor ? { cursor } : {}),
      });
      if (r.status !== 200) throw new Error('expected 200');
      seen.push(...r.body.items.map((i) => i.id));
      flagged += r.body.items.filter((i) => i.previouslyRejected).length;
      if (!r.body.nextCursor) break;
      cursor = r.body.nextCursor;
    }
    expect(seen).toHaveLength(4);
    expect(new Set(seen).size).toBe(4);
    expect(flagged).toBe(1);
    expect(await listPayments(prisma, admin.user, { cursor: 'junk' })).toMatchObject({
      status: 400,
      code: 'BAD_CURSOR',
    });
  });

  it("the detail carries the audit timeline with field changes and the user's other payments", async () => {
    const id = await pay();
    await editPendingPayment(prisma, admin, id, { amountBdtClaimed: 450, note: 'fix' });
    await pay({ trxId: 'OTHERTRX01' });
    const d = await getPaymentDetail(prisma, admin.user, id);
    if (d.status !== 200) throw new Error('expected 200');
    expect(d.body.pastPayments).toHaveLength(1);
    expect(d.body.audit[0]).toMatchObject({ action: 'EDITED', actorName: 'Test', note: 'fix' });
    expect(d.body.audit[0]?.changes).toContainEqual({
      field: 'amountBdtClaimed',
      from: '499',
      to: '450',
    });
    expect(d.body.editablePlans.map((p) => p.code)).toContain('STUDENT_PREMIUM_1M');
  });

  it('maskMsisdn keeps three digits and the last four', () => {
    expect(maskMsisdn('01712343421')).toBe('017••••3421');
  });
});

describe('plan promo offers (ADM-18, P2-S10a)', () => {
  const offer = {
    compareAtPriceBdt: 699,
    promoBadgeBn: 'লঞ্চ অফার',
    promoBadgeEn: 'Launch offer',
    firstTimeOnly: true,
  };

  it('sets, audits and clears an offer on a paid plan; the price itself is untouched', async () => {
    expect(await updatePlan(prisma, admin, plans.m6.id, offer)).toEqual({ ok: true });
    expect(await prisma.plan.findUniqueOrThrow({ where: { id: plans.m6.id } })).toMatchObject({
      ...offer,
      priceBdt: 499,
    });
    const audit = await prisma.auditLog.findMany({
      where: { entityId: plans.m6.id, actorId: admin.user.id, action: { contains: 'plan' } },
      orderBy: { createdAt: 'desc' },
    });
    expect(JSON.stringify(audit[0]?.after)).toContain('699');
    expect(
      await updatePlan(prisma, admin, plans.m6.id, {
        compareAtPriceBdt: null,
        promoBadgeBn: null,
        promoBadgeEn: null,
        firstTimeOnly: false,
      }),
    ).toEqual({ ok: true });
    expect(await prisma.plan.findUniqueOrThrow({ where: { id: plans.m6.id } })).toMatchObject({
      compareAtPriceBdt: null,
      promoBadgeBn: null,
      firstTimeOnly: false,
    });
  });

  it('the crossed-out price must be above the price charged, on the merged values (also when only the price moves)', async () => {
    const bad = { ok: false, status: 422, code: 'INVALID_PROMO' };
    expect(await updatePlan(prisma, admin, plans.m6.id, { compareAtPriceBdt: 499 })).toMatchObject(
      bad,
    );
    expect(await updatePlan(prisma, admin, plans.m6.id, { compareAtPriceBdt: 100 })).toMatchObject(
      bad,
    );
    expect(await updatePlan(prisma, admin, plans.m6.id, { compareAtPriceBdt: 699 })).toEqual({
      ok: true,
    });
    // raising the price to the old price would leave a "discount" of nothing: refused
    expect(await updatePlan(prisma, admin, plans.m6.id, { priceBdt: 699 })).toMatchObject(bad);
    expect(await updatePlan(prisma, admin, plans.m6.id, { priceBdt: 599 })).toEqual({ ok: true });
    expect((await prisma.plan.findUniqueOrThrow({ where: { id: plans.m6.id } })).priceBdt).toBe(
      599,
    );
  });

  it('badges are 1 to 40 characters; the Free plan can never carry an offer; a new plan takes one too', async () => {
    expect(await updatePlan(prisma, admin, plans.m6.id, { promoBadgeBn: '' })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(
      await updatePlan(prisma, admin, plans.m6.id, { promoBadgeEn: 'x'.repeat(41) }),
    ).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(await updatePlan(prisma, admin, plans.free.id, { firstTimeOnly: true })).toMatchObject({
      ok: false,
      code: 'INVALID_PROMO',
    });
    expect(await updatePlan(prisma, admin, plans.free.id, { promoBadgeEn: 'Free!' })).toMatchObject(
      {
        ok: false,
        code: 'INVALID_PROMO',
      },
    );
    expect(await prisma.plan.findUniqueOrThrow({ where: { id: plans.free.id } })).toMatchObject({
      firstTimeOnly: false,
      promoBadgeEn: null,
    });
    const made = await createPlan(prisma, admin, {
      code: 'STUDENT_PREMIUM_3M_PROMO',
      audience: 'STUDENT',
      nameBn: 'তিন মাস',
      nameEn: 'Three months',
      priceBdt: 299,
      durationDays: 90,
      fixedEndAt: null,
      rank: 10,
      isPurchasable: true,
      status: 'ACTIVE',
      sortOrder: 40,
      ...offer,
      compareAtPriceBdt: 399,
    });
    expect(made).toMatchObject({ ok: true });
    expect(
      await createPlan(prisma, admin, {
        code: 'STUDENT_BAD_OFFER',
        audience: 'STUDENT',
        nameBn: 'ক',
        nameEn: 'x',
        priceBdt: 299,
        durationDays: 90,
        fixedEndAt: null,
        rank: 10,
        isPurchasable: true,
        status: 'ACTIVE',
        sortOrder: 41,
        compareAtPriceBdt: 299,
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_PROMO' });
    // the database says the same, whatever the app does (CHECK constraints in migration 0019)
    await expect(
      prisma.plan.update({ where: { id: plans.m1.id }, data: { compareAtPriceBdt: 100 } }),
    ).rejects.toThrow();
    await expect(
      prisma.plan.update({ where: { id: plans.free.id }, data: { firstTimeOnly: true } }),
    ).rejects.toThrow();
  });
});

describe('plans and receiving accounts (ADM-17, ADM-18, ADM-19, PRD I.1)', () => {
  it('edits price, rank, status, term and limits with an audit; a price change leaves existing snapshots alone', async () => {
    const id = await pay();
    const r = await updatePlan(prisma, admin, plans.m6.id, {
      priceBdt: 599,
      rank: 5,
      status: 'HIDDEN',
      limits: [{ featureKey: 'EXAMS_PER_DAY', limitValue: 50, period: 'DAY', enabled: true }],
    });
    expect(r).toEqual({ ok: true });
    expect(await prisma.plan.findUniqueOrThrow({ where: { id: plans.m6.id } })).toMatchObject({
      priceBdt: 599,
      rank: 5,
      status: 'HIDDEN',
    });
    expect(
      (
        await prisma.planFeatureLimit.findUniqueOrThrow({
          where: { planId_featureKey: { planId: plans.m6.id, featureKey: 'EXAMS_PER_DAY' } },
        })
      ).limitValue,
    ).toBe(50);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id } })).priceBdtSnapshot).toBe(499);
    const a = await prisma.auditLog.findFirst({
      where: { entityId: plans.m6.id, action: 'plan.update' },
      orderBy: { createdAt: 'desc' },
    });
    expect(a?.before).toMatchObject({ priceBdt: 499, rank: expect.any(Number) as unknown });
    expect(a?.after).toMatchObject({ priceBdt: 599, rank: 5, status: 'HIDDEN' });
  });

  it('validates the term: a past fixed end, both or neither term, and the free plan stays free', async () => {
    const paid = plans.m1.id;
    expect(
      await updatePlan(
        prisma,
        admin,
        paid,
        { fixedEndAt: '2020-01-01T00:00:00.000Z', durationDays: null },
        NOW,
      ),
    ).toMatchObject({ ok: false, code: 'FIXED_END_IN_PAST' });
    expect(
      await updatePlan(prisma, admin, paid, { fixedEndAt: '2030-01-01T00:00:00.000Z' }, NOW),
    ).toMatchObject({ ok: false, code: 'TERM_REQUIRED' });
    expect(await updatePlan(prisma, admin, paid, { durationDays: null }, NOW)).toMatchObject({
      ok: false,
      code: 'TERM_REQUIRED',
    });
    expect(
      await updatePlan(
        prisma,
        admin,
        paid,
        { durationDays: null, fixedEndAt: '2030-01-01T00:00:00.000Z' },
        NOW,
      ),
    ).toEqual({ ok: true });
    expect(await updatePlan(prisma, admin, plans.free.id, { priceBdt: 10 })).toMatchObject({
      ok: false,
      code: 'FREE_PLAN_RULES',
    });
    expect(await updatePlan(prisma, admin, plans.free.id, { status: 'HIDDEN' })).toMatchObject({
      ok: false,
      code: 'FREE_PLAN_RULES',
    });
    expect(await updatePlan(prisma, admin, uuidv7(), { rank: 1 })).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(await updatePlan(prisma, admin, paid, { priceBdt: -1 })).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it('creates a plan (unique code, valid term) and audits it', async () => {
    const body = {
      code: 'STUDENT_HSC_2028',
      audience: 'STUDENT',
      nameBn: 'এইচএসসি ২০২৮',
      nameEn: 'HSC 2028',
      priceBdt: 799,
      durationDays: null,
      fixedEndAt: '2028-06-30T00:00:00.000Z',
      rank: 2,
      isPurchasable: true,
      status: 'ACTIVE',
      sortOrder: 4,
      limits: [{ featureKey: 'BOOKMARK_MAX', limitValue: null, period: 'NONE', enabled: true }],
    };
    const r = await createPlan(prisma, admin, body, NOW);
    expect(r.ok).toBe(true);
    expect(await createPlan(prisma, admin, body, NOW)).toMatchObject({
      ok: false,
      status: 409,
      code: 'CODE_TAKEN',
    });
    expect(await createPlan(prisma, admin, { ...body, code: 'x' }, NOW)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(
      await createPlan(
        prisma,
        admin,
        { ...body, code: 'OTHER_PLAN', fixedEndAt: '2020-01-01T00:00:00.000Z' },
        NOW,
      ),
    ).toMatchObject({ ok: false, code: 'FIXED_END_IN_PAST' });
    expect(await prisma.auditLog.count({ where: { action: 'plan.create' } })).toBeGreaterThan(0);
  });

  it('creates and edits receiving accounts (normalised number, audited)', async () => {
    const c = await createAccount(prisma, admin, {
      msisdn: '+৮৮০১৭৯৯-৯৯৯৯৯৯',
      label: 'পিআরএ',
      isActive: true,
    });
    expect(c.ok && c.account.msisdn).toBe('01799999999');
    expect(
      await createAccount(prisma, admin, { msisdn: '12345', label: 'x', isActive: true }),
    ).toMatchObject({ ok: false, code: 'INVALID_MSISDN' });
    if (!c.ok) return;
    const u = await updateAccount(prisma, admin, c.account.id, { label: 'নতুন', isActive: false });
    expect(u.ok && u.account).toMatchObject({ label: 'নতুন', isActive: false });
    expect(await updateAccount(prisma, admin, uuidv7(), { label: 'x' })).toMatchObject({
      ok: false,
      status: 404,
    });
    const a = await prisma.auditLog.findFirst({
      where: { entityId: c.account.id, action: 'paymentAccount.update' },
    });
    expect(a?.before).toMatchObject({ label: 'পিআরএ', isActive: true });
    const l = await listAccounts(prisma, admin);
    expect(l.ok && l.body.items).toHaveLength(2);
  });
});
