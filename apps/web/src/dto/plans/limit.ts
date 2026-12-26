import { z } from 'zod';

// The body of a plan-limit refusal (OV-12). Same shape from every enforcement point so one client sheet renders it.
// Counts and the plan's number only: nothing about the question, exam or answer that was refused.
export const LIMITED_FEATURES = [
  'BOOKMARK_MAX',
  'EXAMS_PER_DAY',
  'MISTAKE_PRACTICE_SESSIONS_PER_DAY',
  'PRACTICE_CHECKS_PER_DAY',
  'MODEL_TEST_ACCESS',
] as const;
export type LimitedFeature = (typeof LIMITED_FEATURES)[number];

/**
 * Every feature a refusal can name. `CQ_ANSWER_VIEW` is not a PUB-14 line: it is the 403 a guest or Free student gets for a
 * CQ answer in a chapter whose free preview is below 100% (P2-S10a).
 */
export const PLAN_LIMIT_FEATURES = [...LIMITED_FEATURES, 'CQ_ANSWER_VIEW'] as const;
export type PlanLimitFeature = (typeof PLAN_LIMIT_FEATURES)[number];

export const planLimitSchema = z
  .object({
    code: z.literal('PLAN_LIMIT'),
    featureKey: z.enum(PLAN_LIMIT_FEATURES),
    /** The plan's number; null when the feature is simply not in the plan. */
    limit: z.number().int().min(0).nullable(),
    used: z.number().int().min(0),
    reason: z.enum(['LIMIT_REACHED', 'NOT_INCLUDED']),
  })
  .strict();
export type PlanLimitBody = z.infer<typeof planLimitSchema>;
