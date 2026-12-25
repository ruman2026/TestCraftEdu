import type { Prisma, PrismaClient } from '@hsc/db';

// Entitlement stacking (PRD I.6): a new entitlement starts at max(now, the latest endsAt of the user's active
// entitlements with the SAME OR HIGHER rank), so a renewal extends access without losing the days already paid for,
// while a higher-rank plan bought on top of a lower one starts straight away.

const DAY_MS = 86_400_000;

export interface PlanTerms {
  rank: number;
  durationDays: number | null;
  fixedEndAt: Date | null;
}
export interface ExistingEntitlement {
  rank: number;
  endsAt: Date;
}

export type EntitlementWindow =
  { ok: true; startsAt: Date; endsAt: Date } | { ok: false; code: 'FIXED_END_PASSED' | 'NO_TERM' };

export function computeEntitlementWindow(
  now: Date,
  plan: PlanTerms,
  active: readonly ExistingEntitlement[],
): EntitlementWindow {
  let startsAt = now;
  for (const e of active)
    if (e.rank >= plan.rank && e.endsAt.getTime() > startsAt.getTime()) startsAt = e.endsAt;
  if (plan.fixedEndAt) {
    // "until 30 Jun 2027": approval is blocked once that date is behind the start (PRD I.6).
    return plan.fixedEndAt.getTime() > startsAt.getTime()
      ? { ok: true, startsAt, endsAt: plan.fixedEndAt }
      : { ok: false, code: 'FIXED_END_PASSED' };
  }
  if (plan.durationDays === null || plan.durationDays <= 0) return { ok: false, code: 'NO_TERM' };
  return { ok: true, startsAt, endsAt: new Date(startsAt.getTime() + plan.durationDays * DAY_MS) };
}

/** The window a new entitlement for `planId` would get for `userId` right now, from the database (call inside the approval transaction). */
export async function planEntitlementWindow(
  db: PrismaClient | Prisma.TransactionClient,
  userId: string,
  planId: string,
  now: Date,
): Promise<EntitlementWindow | { ok: false; code: 'NO_PLAN' }> {
  const plan = await db.plan.findUnique({
    where: { id: planId },
    select: { rank: true, durationDays: true, fixedEndAt: true, audience: true },
  });
  if (!plan) return { ok: false, code: 'NO_PLAN' };
  const active = await db.entitlement.findMany({
    where: { userId, status: 'ACTIVE', endsAt: { gt: now }, plan: { audience: plan.audience } },
    select: { endsAt: true, plan: { select: { rank: true } } },
    take: 200,
  });
  return computeEntitlementWindow(
    now,
    plan,
    active.map((e) => ({ rank: e.plan.rank, endsAt: e.endsAt })),
  );
}
