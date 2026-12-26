import {
  FREE_LIMIT_DEFAULTS,
  PAID_PLAN_FALLBACK_LIMITS,
  type FeatureKey,
  type LimitPeriod,
  type PlanAudience,
  type Prisma,
  type PrismaClient,
} from '@hsc/db';
import { LruTtlCache } from '../lru';

// The entitlement engine's read side (PRD I.2, I.6). The effective plan at time t is the highest-rank ACTIVE
// entitlement with startsAt <= t < endsAt, else the audience's free plan. Expiry needs no job: it is computed by time.
//
// Two entry points, on purpose:
//  - `getEffectivePlan(db, …)` always reads the database. Every enforcement point (a limit check, a start, a payment)
//    uses it inside its own transaction, because the database is the authority (PRD I.6).
//  - `getEffectivePlanCached(…)` is for DISPLAY only (/me, notice matching, pricing CTA state): a 60 s, 5,000-user LRU
//    that `invalidateUserCache` clears. Never use it to allow or deny an action.

type Db = PrismaClient | Prisma.TransactionClient;

export const PLAN_CACHE_TTL_MS = 60_000;
export const PLAN_CACHE_MAX = 5_000;

export interface LimitView {
  /** null = unlimited. */
  limitValue: number | null;
  period: LimitPeriod;
  /** false = the feature is not included in the plan at all. */
  enabled: boolean;
}

export interface EffectivePlan {
  /** null only for the synthetic Free plan used before any plan row exists. */
  planId: string | null;
  code: string;
  nameBn: string;
  nameEn: string;
  rank: number;
  isFree: boolean;
  /** When the paid entitlement ends; null for Free. */
  endsAt: Date | null;
  limits: Partial<Record<FeatureKey, LimitView>>;
}

const planSelect = {
  id: true,
  code: true,
  nameBn: true,
  nameEn: true,
  rank: true,
  isFree: true,
  limits: { select: { featureKey: true, limitValue: true, period: true, enabled: true } },
} as const satisfies Prisma.PlanSelect;
type PlanRow = Prisma.PlanGetPayload<{ select: typeof planSelect }>;

/**
 * A feature the effective plan has no row for falls back to the Free defaults in code (never to "unlimited"), and a
 * key with no default at all is "not included". Premium rows are seeded for every key, so this is a safety net.
 */
export function limitsOf(
  plan: Pick<PlanRow, 'limits' | 'isFree'>,
): Partial<Record<FeatureKey, LimitView>> {
  // A PAID plan with no row for a feature added after it was created (PRACTICE_CHECKS_PER_DAY) is unlimited there,
  // never the Free number: a paying student must not drop to "20 a day" because nobody re-ran the seed.
  const out: Partial<Record<FeatureKey, LimitView>> = {
    ...FREE_LIMIT_DEFAULTS,
    ...(plan.isFree ? {} : PAID_PLAN_FALLBACK_LIMITS),
  };
  for (const l of plan.limits)
    out[l.featureKey] = { limitValue: l.limitValue, period: l.period, enabled: l.enabled };
  return out;
}

/** The Free fallback when a database has no active Free plan row yet (fresh database, tests): same numbers as the seed. */
export const SYNTHETIC_FREE: EffectivePlan = {
  planId: null,
  code: 'STUDENT_FREE',
  nameBn: 'ফ্রি',
  nameEn: 'Free',
  rank: 0,
  isFree: true,
  endsAt: null,
  limits: { ...FREE_LIMIT_DEFAULTS },
};

/** The effective plan of `userId` at `at`, read from the database now. */
export async function getEffectivePlan(
  db: Db,
  userId: string,
  at: Date = new Date(),
  audience: PlanAudience = 'STUDENT',
): Promise<EffectivePlan> {
  const ent = await db.entitlement.findFirst({
    where: {
      userId,
      status: 'ACTIVE',
      startsAt: { lte: at },
      endsAt: { gt: at },
      plan: { audience },
    },
    orderBy: [{ plan: { rank: 'desc' } }, { endsAt: 'desc' }],
    select: { endsAt: true, plan: { select: planSelect } },
  });
  if (ent) return toEffective(ent.plan, ent.endsAt);
  const free = await db.plan.findFirst({
    where: { audience, isFree: true, status: 'ACTIVE' },
    select: planSelect,
  });
  return free ? toEffective(free, null) : SYNTHETIC_FREE;
}

function toEffective(plan: PlanRow, endsAt: Date | null): EffectivePlan {
  return {
    planId: plan.id,
    code: plan.code,
    nameBn: plan.nameBn,
    nameEn: plan.nameEn,
    rank: plan.rank,
    isFree: plan.isFree,
    endsAt,
    limits: limitsOf(plan),
  };
}

const cache = new LruTtlCache<EffectivePlan>(PLAN_CACHE_MAX, PLAN_CACHE_TTL_MS);

/** DISPLAY ONLY. Cached for 60 s per user; `invalidateUserCache(userId)` clears it. */
export async function getEffectivePlanCached(
  db: Db,
  userId: string,
  now: Date = new Date(),
): Promise<EffectivePlan> {
  const hit = cache.get(userId);
  // A cached paid plan whose end has passed is stale by definition: recompute instead of showing Premium.
  if (hit && (hit.endsAt === null || hit.endsAt > now)) return hit;
  const fresh = await getEffectivePlan(db, userId, now);
  cache.set(userId, fresh);
  return fresh;
}

/** Called by `invalidateUserCache` (PRD I.6): one helper clears the auth cache and this one. */
export function invalidatePlanCache(userId: string): void {
  cache.delete(userId);
}

export const isPremium = (p: EffectivePlan): boolean => !p.isFree;

/** The limit row of `key` for this plan; "not included" when nothing defines it. */
export function limitOf(plan: EffectivePlan, key: FeatureKey): LimitView {
  return plan.limits[key] ?? { limitValue: null, period: 'NONE', enabled: false };
}
