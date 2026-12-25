import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '@hsc/db';
import { suspendUser } from '@/lib/auth/actions';
import { invalidateUserCache } from '@/lib/auth/user-context';
import { makeUser } from '@/lib/auth/test-helpers';
import type { AuthUser } from '@/lib/auth/authorize';
import { prisma, wipe } from '@/lib/imports/test-support';
import { getEffectivePlan, getEffectivePlanCached } from './effective';
import { planEntitlementWindow } from './stacking';
import { ensureDefaultPlans, grantPremiumForTests, type SeededPlans } from './test-support';

// PRD I.2, I.6 against real PostgreSQL: the effective plan by time and rank, stacking from the database, the display
// cache and invalidateUserCache, and the plan constraints from migration 0016.

let student: AuthUser;
let plans: SeededPlans;
const NOW = new Date('2027-01-10T04:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

beforeAll(async () => {
  await wipe();
  student = await makeUser(prisma, { roles: ['STUDENT'] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.entitlement.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  plans = await ensureDefaultPlans(prisma);
});

const grant = (planId: string, startsAt: Date, endsAt: Date, over: Record<string, unknown> = {}) =>
  prisma.entitlement.create({
    data: {
      id: uuidv7(),
      userId: student.id,
      planId,
      source: 'ADMIN_GRANT',
      startsAt,
      endsAt,
      ...over,
    },
  });

describe('getEffectivePlan (PRD I.6)', () => {
  it('is the Free plan with its limits when the user has no entitlement', async () => {
    const p = await getEffectivePlan(prisma, student.id, NOW);
    expect(p).toMatchObject({ code: 'STUDENT_FREE', isFree: true, endsAt: null });
    expect(p.limits['BOOKMARK_MAX']).toMatchObject({ limitValue: 200, enabled: true });
    expect(p.limits['MODEL_TEST_ACCESS']).toMatchObject({ enabled: false });
  });

  it('a covering ACTIVE entitlement wins; before startsAt, at endsAt and after are Free', async () => {
    await grant(plans.m1.id, day(1), day(31));
    expect((await getEffectivePlan(prisma, student.id, NOW)).isFree).toBe(true); // not started
    expect(await getEffectivePlan(prisma, student.id, day(1))).toMatchObject({
      code: 'STUDENT_PREMIUM_1M',
    });
    expect((await getEffectivePlan(prisma, student.id, day(31))).isFree).toBe(true); // endsAt is exclusive
    expect((await getEffectivePlan(prisma, student.id, day(60))).isFree).toBe(true);
  });

  it('a REVOKED entitlement never counts', async () => {
    await grant(plans.m1.id, day(-1), day(30), { status: 'REVOKED', revokedReason: 'refund' });
    expect((await getEffectivePlan(prisma, student.id, NOW)).isFree).toBe(true);
  });

  it('the highest rank wins, then the latest end', async () => {
    const hi = await prisma.plan.create({
      data: {
        id: uuidv7(),
        code: 'STUDENT_PREMIUM_PLUS',
        audience: 'STUDENT',
        nameBn: 'প্লাস',
        nameEn: 'Plus',
        priceBdt: 999,
        durationDays: 365,
        rank: 20,
        isFree: false,
      },
    });
    await grant(plans.m6.id, day(-1), day(100));
    await grant(hi.id, day(-1), day(10));
    expect(await getEffectivePlan(prisma, student.id, NOW)).toMatchObject({
      code: 'STUDENT_PREMIUM_PLUS',
    });
    expect(await getEffectivePlan(prisma, student.id, day(20))).toMatchObject({
      code: 'STUDENT_PREMIUM_6M',
    });
  });

  it('a database with no Free plan row falls back to the same Free limits from code', async () => {
    await prisma.planFeatureLimit.deleteMany();
    await prisma.plan.deleteMany();
    const p = await getEffectivePlan(prisma, student.id, NOW);
    expect(p).toMatchObject({ code: 'STUDENT_FREE', planId: null, isFree: true });
    expect(p.limits['EXAMS_PER_DAY']?.limitValue).toBe(3);
  });

  it('an unlimited Premium limit is null, and a missing row falls back to the Free default (never unlimited)', async () => {
    await grant(plans.m1.id, day(-1), day(30));
    await prisma.planFeatureLimit.delete({
      where: { planId_featureKey: { planId: plans.m1.id, featureKey: 'BOOKMARK_MAX' } },
    });
    const p = await getEffectivePlan(prisma, student.id, NOW);
    expect(p.limits['EXAMS_PER_DAY']).toMatchObject({ limitValue: null, enabled: true });
    expect(p.limits['BOOKMARK_MAX']?.limitValue).toBe(200);
  });
});

describe('entitlement stacking from the database (PRD I.6)', () => {
  it('a renewal of the same plan starts when the running entitlement ends', async () => {
    await grant(plans.m1.id, day(-10), day(20));
    const w = await planEntitlementWindow(prisma, student.id, plans.m1.id, NOW);
    expect(w).toMatchObject({ ok: true, startsAt: day(20), endsAt: day(50) });
  });

  it('the 1-month and 6-month plans share a rank, so buying 6M on top of 1M stacks', async () => {
    await grant(plans.m1.id, day(-10), day(20));
    const w = await planEntitlementWindow(prisma, student.id, plans.m6.id, NOW);
    expect(w).toMatchObject({ ok: true, startsAt: day(20), endsAt: day(200) });
  });

  it('a revoked or expired entitlement does not push the start', async () => {
    await grant(plans.m1.id, day(-60), day(-30));
    await grant(plans.m1.id, day(-10), day(40), { status: 'REVOKED' });
    expect(await planEntitlementWindow(prisma, student.id, plans.m1.id, NOW)).toMatchObject({
      ok: true,
      startsAt: NOW,
    });
  });

  it('a fixed-date plan whose date has passed is blocked', async () => {
    const fixed = await prisma.plan.create({
      data: {
        id: uuidv7(),
        code: 'STUDENT_HSC_2027',
        audience: 'STUDENT',
        nameBn: 'এইচএসসি ২০২৭',
        nameEn: 'HSC 2027',
        priceBdt: 799,
        fixedEndAt: day(-1),
        rank: 10,
        isFree: false,
      },
    });
    expect(await planEntitlementWindow(prisma, student.id, fixed.id, NOW)).toEqual({
      ok: false,
      code: 'FIXED_END_PASSED',
    });
  });
});

describe('the display cache and invalidateUserCache (PRD I.6)', () => {
  it('serves the cached plan for display until the user cache is invalidated', async () => {
    expect((await getEffectivePlanCached(prisma, student.id, NOW)).isFree).toBe(true);
    await grant(plans.m1.id, day(-1), day(30));
    expect((await getEffectivePlanCached(prisma, student.id, NOW)).isFree).toBe(true); // stale on purpose
    invalidateUserCache(student.id);
    expect(await getEffectivePlanCached(prisma, student.id, NOW)).toMatchObject({
      code: 'STUDENT_PREMIUM_1M',
    });
    // the database, not the cache, decides: a direct read is always current
    await prisma.entitlement.updateMany({
      where: { userId: student.id },
      data: { status: 'REVOKED' },
    });
    expect((await getEffectivePlan(prisma, student.id, NOW)).isFree).toBe(true);
  });

  it('a cached paid plan is not shown after its end time', async () => {
    await grant(plans.m1.id, day(-1), day(2));
    invalidateUserCache(student.id);
    expect((await getEffectivePlanCached(prisma, student.id, NOW)).isFree).toBe(false);
    expect((await getEffectivePlanCached(prisma, student.id, day(3))).isFree).toBe(true);
  });

  it('suspendUser clears the plan cache too (one helper for all six actions)', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const target = await makeUser(prisma, { roles: ['STUDENT'] });
    expect((await getEffectivePlanCached(prisma, target.id, NOW)).isFree).toBe(true);
    await grantPremiumForTests(prisma, target.id, { startsAt: day(-1), endsAt: day(30) });
    expect((await getEffectivePlanCached(prisma, target.id, NOW)).isFree).toBe(true); // still the cached Free
    await suspendUser(
      prisma,
      { user: admin, ipHash: null },
      { targetUserId: target.id, reason: 'test' },
    );
    expect((await getEffectivePlanCached(prisma, target.id, NOW)).isFree).toBe(false);
  });
});

describe('plan constraints (migration 0016)', () => {
  it('only one ACTIVE free plan per audience; a RETIRED free plan does not count', async () => {
    await expect(
      prisma.plan.create({
        data: {
          id: uuidv7(),
          code: 'STUDENT_FREE_2',
          audience: 'STUDENT',
          nameBn: 'ফ্রি২',
          nameEn: 'Free 2',
          priceBdt: 0,
          rank: 0,
          isFree: true,
        },
      }),
    ).rejects.toThrow(/one_free_plan_per_audience|Unique constraint/);
    await prisma.plan.update({ where: { id: plans.free.id }, data: { status: 'RETIRED' } });
    await expect(
      prisma.plan.create({
        data: {
          id: uuidv7(),
          code: 'STUDENT_FREE_2',
          audience: 'STUDENT',
          nameBn: 'ফ্রি২',
          nameEn: 'Free 2',
          priceBdt: 0,
          rank: 0,
          isFree: true,
        },
      }),
    ).resolves.toBeTruthy();
  });

  it('a paid plan has a duration or a fixed end, not both and not neither', async () => {
    const base = {
      audience: 'STUDENT' as const,
      nameBn: 'প',
      nameEn: 'P',
      priceBdt: 10,
      rank: 5,
      isFree: false,
    };
    await expect(
      prisma.plan.create({ data: { id: uuidv7(), code: 'BAD_NONE', ...base } }),
    ).rejects.toThrow();
    await expect(
      prisma.plan.create({
        data: { id: uuidv7(), code: 'BAD_BOTH', ...base, durationDays: 30, fixedEndAt: day(30) },
      }),
    ).rejects.toThrow();
  });

  it('one entitlement per payment (Entitlement.paymentId unique)', async () => {
    const acct = await prisma.paymentReceivingAccount.create({
      data: { id: uuidv7(), method: 'BKASH_SEND_MONEY', msisdn: '01700000000', label: 'test' },
    });
    const pay = await prisma.payment.create({
      data: {
        id: uuidv7(),
        userId: student.id,
        planId: plans.m1.id,
        method: 'BKASH_SEND_MONEY',
        receivingAccountId: acct.id,
        priceBdtSnapshot: 149,
        amountBdtClaimed: 149,
        senderMsisdn: '01712345678',
        trxId: 'AAAA1111BB',
        userReferenceCode: 'ABCDEF',
        status: 'APPROVED',
      },
    });
    await grant(plans.m1.id, day(0), day(30), { source: 'PAYMENT', paymentId: pay.id });
    await expect(
      grant(plans.m1.id, day(30), day(60), { source: 'PAYMENT', paymentId: pay.id }),
    ).rejects.toThrow();
  });
});
