import { DEFAULT_STUDENT_PLANS, uuidv7, type FeatureKey, type PrismaClient } from '@hsc/db';

// Test support (integration tests only): the real default plans, inserted the way the seed does.

export interface SeededPlans {
  free: { id: string; code: string };
  m1: { id: string; code: string };
  m6: { id: string; code: string };
}

export async function seedDefaultPlans(
  prisma: PrismaClient,
  overrides: { freeLimits?: Partial<Record<FeatureKey, number | null>> } = {},
): Promise<SeededPlans> {
  const out: Record<string, { id: string; code: string }> = {};
  for (const p of DEFAULT_STUDENT_PLANS) {
    const id = uuidv7();
    await prisma.plan.create({
      data: {
        id,
        code: p.code,
        audience: 'STUDENT',
        nameBn: p.nameBn,
        nameEn: p.nameEn,
        priceBdt: p.priceBdt,
        durationDays: p.durationDays,
        rank: p.rank,
        isFree: p.isFree,
        isPurchasable: !p.isFree,
        sortOrder: p.sortOrder,
      },
    });
    for (const [k, l] of Object.entries(p.limits)) {
      const key = k as FeatureKey;
      const over = p.isFree ? overrides.freeLimits?.[key] : undefined;
      await prisma.planFeatureLimit.create({
        data: {
          planId: id,
          featureKey: key,
          limitValue: over === undefined ? l.limitValue : over,
          period: l.period,
          enabled: l.enabled,
        },
      });
    }
    out[p.code] = { id, code: p.code };
  }
  return {
    free: out['STUDENT_FREE'] as { id: string; code: string },
    m1: out['STUDENT_PREMIUM_1M'] as { id: string; code: string },
    m6: out['STUDENT_PREMIUM_6M'] as { id: string; code: string },
  };
}

/** Find-or-create the default plans (safe to call from many tests; never alters an existing row). */
export async function ensureDefaultPlans(prisma: PrismaClient): Promise<SeededPlans> {
  const have = await prisma.plan.findUnique({
    where: { code: 'STUDENT_FREE' },
    select: { id: true },
  });
  if (!have) return seedDefaultPlans(prisma);
  const rows = await prisma.plan.findMany({
    where: { code: { in: ['STUDENT_FREE', 'STUDENT_PREMIUM_1M', 'STUDENT_PREMIUM_6M'] } },
    select: { id: true, code: true },
  });
  const by = (code: string) => rows.find((r) => r.code === code) as { id: string; code: string };
  return { free: by('STUDENT_FREE'), m1: by('STUDENT_PREMIUM_1M'), m6: by('STUDENT_PREMIUM_6M') };
}

/** Give `userId` a Premium entitlement covering [startsAt, endsAt) (default: from an hour ago for 30 days). */
export async function grantPremiumForTests(
  prisma: PrismaClient,
  userId: string,
  opts: {
    planCode?: 'STUDENT_PREMIUM_1M' | 'STUDENT_PREMIUM_6M';
    startsAt?: Date;
    endsAt?: Date;
  } = {},
): Promise<string> {
  const plans = await ensureDefaultPlans(prisma);
  const plan = opts.planCode === 'STUDENT_PREMIUM_6M' ? plans.m6 : plans.m1;
  const startsAt = opts.startsAt ?? new Date(Date.now() - 3_600_000);
  const id = uuidv7();
  await prisma.entitlement.create({
    data: {
      id,
      userId,
      planId: plan.id,
      source: 'ADMIN_GRANT',
      startsAt,
      endsAt: opts.endsAt ?? new Date(startsAt.getTime() + 30 * 86_400_000),
    },
  });
  return id;
}
