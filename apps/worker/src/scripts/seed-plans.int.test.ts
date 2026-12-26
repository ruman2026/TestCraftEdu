import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient, uuidv7, wipeQuestionsForTests } from '@hsc/db';
import { seedPlans } from './seed-plans';

const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 2);
afterAll(async () => {
  await wipeQuestionsForTests(prisma);
  await prisma.$disconnect();
});
beforeEach(async () => {
  await wipeQuestionsForTests(prisma);
});

describe('plans seed (P2-S8a, PRD I.1, I.2)', () => {
  it('creates the three student plans with the default limits', async () => {
    expect(await seedPlans(prisma)).toEqual({
      plansCreated: 3,
      plansExisting: 0,
      limitsCreated: 21,
    });
    const plans = await prisma.plan.findMany({
      include: { limits: true },
      orderBy: { sortOrder: 'asc' },
    });
    expect(
      plans.map((p) => [p.code, p.priceBdt, p.durationDays, p.isFree, p.isPurchasable, p.rank]),
    ).toEqual([
      ['STUDENT_FREE', 0, null, true, false, 0],
      ['STUDENT_PREMIUM_1M', 149, 30, false, true, 10],
      ['STUDENT_PREMIUM_6M', 499, 180, false, true, 10],
    ]);
    const lim = (code: string, key: string) =>
      plans.find((p) => p.code === code)?.limits.find((l) => l.featureKey === key);
    expect(lim('STUDENT_FREE', 'EXAMS_PER_DAY')).toMatchObject({
      limitValue: 3,
      period: 'DAY',
      enabled: true,
    });
    expect(lim('STUDENT_FREE', 'MISTAKE_PRACTICE_SESSIONS_PER_DAY')).toMatchObject({
      limitValue: 3,
    });
    expect(lim('STUDENT_FREE', 'BOOKMARK_MAX')).toMatchObject({ limitValue: 200 });
    // P2-S10a: 20 practice answer checks a day on Free; Premium is unlimited.
    expect(lim('STUDENT_FREE', 'PRACTICE_CHECKS_PER_DAY')).toMatchObject({
      limitValue: 20,
      period: 'DAY',
      enabled: true,
    });
    for (const code of ['STUDENT_PREMIUM_1M', 'STUDENT_PREMIUM_6M'])
      expect(lim(code, 'PRACTICE_CHECKS_PER_DAY')).toMatchObject({
        limitValue: null,
        enabled: true,
      });
    expect(lim('STUDENT_FREE', 'MODEL_TEST_ACCESS')).toMatchObject({ enabled: false });
    for (const code of ['STUDENT_PREMIUM_1M', 'STUDENT_PREMIUM_6M']) {
      expect(lim(code, 'EXAMS_PER_DAY')).toMatchObject({ limitValue: null, enabled: true });
      expect(lim(code, 'BOOKMARK_MAX')).toMatchObject({ limitValue: null });
      expect(lim(code, 'MODEL_TEST_ACCESS')).toMatchObject({ enabled: true });
    }
    expect(await prisma.auditLog.count({ where: { action: 'plans.seed' } })).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('is idempotent and never overwrites an admin edit', async () => {
    await seedPlans(prisma);
    await prisma.plan.update({ where: { code: 'STUDENT_PREMIUM_1M' }, data: { priceBdt: 199 } });
    const free = await prisma.plan.findUniqueOrThrow({ where: { code: 'STUDENT_FREE' } });
    await prisma.planFeatureLimit.update({
      where: { planId_featureKey: { planId: free.id, featureKey: 'BOOKMARK_MAX' } },
      data: { limitValue: 50 },
    });
    expect(await seedPlans(prisma)).toEqual({
      plansCreated: 0,
      plansExisting: 3,
      limitsCreated: 0,
    });
    expect(
      (await prisma.plan.findUniqueOrThrow({ where: { code: 'STUDENT_PREMIUM_1M' } })).priceBdt,
    ).toBe(199);
    expect(
      (
        await prisma.planFeatureLimit.findUniqueOrThrow({
          where: { planId_featureKey: { planId: free.id, featureKey: 'BOOKMARK_MAX' } },
        })
      ).limitValue,
    ).toBe(50);
  });

  it('never seeds a receiving account (the real number is founder decision Q7)', async () => {
    await seedPlans(prisma);
    expect(await prisma.paymentReceivingAccount.count()).toBe(0);
  });

  it('skips STUDENT_FREE if another ACTIVE free student plan exists (one_free_plan_per_audience)', async () => {
    await prisma.plan.create({
      data: {
        id: uuidv7(),
        code: 'CUSTOM_FREE',
        audience: 'STUDENT',
        nameBn: 'ফ্রি',
        nameEn: 'Free',
        priceBdt: 0,
        rank: 0,
        isFree: true,
      },
    });
    const r = await seedPlans(prisma);
    expect(r.plansCreated).toBe(2);
    expect(await prisma.plan.count({ where: { code: 'STUDENT_FREE' } })).toBe(0);
  });

  it('tops up a missing limit row without touching the others', async () => {
    await seedPlans(prisma);
    const m = await prisma.plan.findUniqueOrThrow({ where: { code: 'STUDENT_PREMIUM_6M' } });
    await prisma.planFeatureLimit.delete({
      where: { planId_featureKey: { planId: m.id, featureKey: 'CQ_ANSWER_VIEW' } },
    });
    expect(await seedPlans(prisma)).toEqual({
      plansCreated: 0,
      plansExisting: 3,
      limitsCreated: 1,
    });
  });
});
