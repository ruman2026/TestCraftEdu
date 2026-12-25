import type { FeatureKey } from '@hsc/db';
import { planLimitSchema, type PlanLimitBody } from '@/dto/plans/limit';

// The shape of a refused plan-limit check and its OV-12 body. No database access here, so any module (bookmarks,
// attempts, practice) can import it without a cycle.

export interface LimitCheck {
  featureKey: FeatureKey;
  allowed: boolean;
  enabled: boolean;
  /** null = unlimited. */
  limit: number | null;
  used: number;
}

/** The OV-12 body for a refused check. */
export function planLimitBody(c: LimitCheck): PlanLimitBody {
  return planLimitSchema.parse({
    code: 'PLAN_LIMIT',
    featureKey: c.featureKey,
    limit: c.limit,
    used: c.used,
    reason: c.enabled ? 'LIMIT_REACHED' : 'NOT_INCLUDED',
  });
}

export type PlanLimitOutcome = { status: 409; code: 'PLAN_LIMIT'; body: PlanLimitBody };
export const planLimitOutcome = (c: LimitCheck): PlanLimitOutcome => ({
  status: 409,
  code: 'PLAN_LIMIT',
  body: planLimitBody(c),
});
