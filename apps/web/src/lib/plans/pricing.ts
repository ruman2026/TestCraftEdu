import type { PrismaClient } from '@hsc/db';
import { LIMITED_FEATURES } from '@/dto/plans/limit';
import { pricingSchema, type PlanCardDTO, type PricingDTO } from '@/dto/plans/pricing';
import { authorize } from '../auth/authorize';
import { SYNTHETIC_FREE, limitOf, limitsOf, type EffectivePlan } from './effective';

// PUB-14 (PRD I.1, I.2): the plans a student can see: the active Free plan and every ACTIVE, purchasable student plan.
// HIDDEN and RETIRED plans never appear. Public data: no personal state is read here.

function features(plan: Pick<EffectivePlan, 'limits'>): PlanCardDTO['features'] {
  return LIMITED_FEATURES.map((featureKey) => {
    const l = limitOf(plan as EffectivePlan, featureKey);
    return { featureKey, enabled: l.enabled, limit: l.limitValue };
  });
}

export async function loadPricing(prisma: PrismaClient): Promise<PricingDTO | null> {
  if (!authorize(null, 'content.browse').ok) return null; // public: guests allowed
  const rows = await prisma.plan.findMany({
    where: {
      audience: 'STUDENT',
      status: 'ACTIVE',
      OR: [{ isFree: true }, { isPurchasable: true }],
    },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    take: 12,
    select: {
      code: true,
      nameBn: true,
      nameEn: true,
      priceBdt: true,
      durationDays: true,
      fixedEndAt: true,
      isFree: true,
      compareAtPriceBdt: true,
      promoBadgeBn: true,
      promoBadgeEn: true,
      firstTimeOnly: true,
      limits: { select: { featureKey: true, limitValue: true, period: true, enabled: true } },
    },
  });
  const plans: PlanCardDTO[] = rows.map((r) => ({
    code: r.code,
    nameBn: r.nameBn,
    nameEn: r.nameEn,
    priceBdt: r.priceBdt,
    durationDays: r.durationDays,
    fixedEndAt: r.fixedEndAt?.toISOString() ?? null,
    isFree: r.isFree,
    // A "was" price at or below the price is never shown (the CHECK forbids it; this is the belt to that brace).
    compareAtPriceBdt:
      r.compareAtPriceBdt !== null && r.compareAtPriceBdt > r.priceBdt ? r.compareAtPriceBdt : null,
    promoBadgeBn: r.promoBadgeBn,
    promoBadgeEn: r.promoBadgeEn,
    firstTimeOnly: r.firstTimeOnly,
    features: features({ limits: limitsOf(r) }),
  }));
  // A database without a Free plan row still has the Free plan (the code defaults apply): show it, honestly.
  if (!plans.some((p) => p.isFree))
    plans.unshift({
      code: SYNTHETIC_FREE.code,
      nameBn: SYNTHETIC_FREE.nameBn,
      nameEn: SYNTHETIC_FREE.nameEn,
      priceBdt: 0,
      durationDays: null,
      fixedEndAt: null,
      isFree: true,
      features: features(SYNTHETIC_FREE),
    });
  return pricingSchema.parse({ plans });
}
