import type { FeatureKey, LimitPeriod } from './generated/prisma/client';

// Default student plans and Free limits (PRD I.1, I.2). Prices and limits are launch hypotheses [LD-PENDING Q4]: they
// are seed data, editable later in Admin (ADM-17/18, P2-S8b). The web app also reads FREE_LIMIT_DEFAULTS as a safety
// net when a database has no active Free plan row yet, so a fresh database behaves like a seeded one.

export interface LimitDefault {
  /** null = unlimited. */
  limitValue: number | null;
  period: LimitPeriod;
  enabled: boolean;
}

export const FREE_LIMIT_DEFAULTS: Partial<Record<FeatureKey, LimitDefault>> = {
  EXAMS_PER_DAY: { limitValue: 3, period: 'DAY', enabled: true },
  MISTAKE_PRACTICE_SESSIONS_PER_DAY: { limitValue: 3, period: 'DAY', enabled: true },
  BOOKMARK_MAX: { limitValue: 200, period: 'NONE', enabled: true },
  MODEL_TEST_ACCESS: { limitValue: null, period: 'NONE', enabled: false },
  CQ_ANSWER_VIEW: { limitValue: null, period: 'NONE', enabled: true },
  ANALYTICS_ADVANCED: { limitValue: null, period: 'NONE', enabled: false },
  // P2-S10a: practice checks (the key and explanation of one MCQ) are 20 a day on Free.
  PRACTICE_CHECKS_PER_DAY: { limitValue: 20, period: 'DAY', enabled: true },
};

/**
 * What a PAID plan means for a feature it has no row for. `limitsOf` starts from the Free numbers, which would turn a
 * Premium plan created before `PRACTICE_CHECKS_PER_DAY` existed into "20 checks a day"; these rows say "unlimited".
 */
export const PAID_PLAN_FALLBACK_LIMITS: Partial<Record<FeatureKey, LimitDefault>> = {
  PRACTICE_CHECKS_PER_DAY: { limitValue: null, period: 'DAY', enabled: true },
};

const PREMIUM_LIMITS: Partial<Record<FeatureKey, LimitDefault>> = {
  PRACTICE_CHECKS_PER_DAY: { limitValue: null, period: 'DAY', enabled: true },
  EXAMS_PER_DAY: { limitValue: null, period: 'DAY', enabled: true },
  MISTAKE_PRACTICE_SESSIONS_PER_DAY: { limitValue: null, period: 'DAY', enabled: true },
  BOOKMARK_MAX: { limitValue: null, period: 'NONE', enabled: true },
  MODEL_TEST_ACCESS: { limitValue: null, period: 'NONE', enabled: true },
  CQ_ANSWER_VIEW: { limitValue: null, period: 'NONE', enabled: true },
  ANALYTICS_ADVANCED: { limitValue: null, period: 'NONE', enabled: true },
};

export interface PlanSeed {
  code: string;
  nameBn: string;
  nameEn: string;
  priceBdt: number;
  durationDays: number | null;
  rank: number;
  isFree: boolean;
  sortOrder: number;
  limits: Partial<Record<FeatureKey, LimitDefault>>;
}

/** Both Premium plans share one rank so a renewal stacks after the running one instead of overlapping it (PRD I.6). */
export const DEFAULT_STUDENT_PLANS: readonly PlanSeed[] = [
  {
    code: 'STUDENT_FREE',
    nameBn: 'ফ্রি',
    nameEn: 'Free',
    priceBdt: 0,
    durationDays: null,
    rank: 0,
    isFree: true,
    sortOrder: 0,
    limits: FREE_LIMIT_DEFAULTS,
  },
  {
    code: 'STUDENT_PREMIUM_1M',
    nameBn: 'প্রিমিয়াম মাসিক',
    nameEn: 'Premium Monthly',
    priceBdt: 149,
    durationDays: 30,
    rank: 10,
    isFree: false,
    sortOrder: 10,
    limits: PREMIUM_LIMITS,
  },
  {
    code: 'STUDENT_PREMIUM_6M',
    nameBn: 'প্রিমিয়াম ৬ মাস',
    nameEn: 'Premium 6 Months',
    priceBdt: 499,
    durationDays: 180,
    rank: 10,
    isFree: false,
    sortOrder: 20,
    limits: PREMIUM_LIMITS,
  },
];
