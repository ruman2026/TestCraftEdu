import { planLimitSchema, type PlanLimitBody } from '@/dto/plans/limit';
import {
  checkoutSchema,
  paymentHistorySchema,
  type CheckoutDTO,
  type PaymentHistoryDTO,
} from '@/dto/plans/payments';
import { pricingSchema, type PricingDTO } from '@/dto/plans/pricing';

// Gate 1 mock data for PUB-14, STU-16, STU-17, OV-12 and OV-13 (P2-S8a). Sample content in the shape the real DTOs have.
// The receiving number below is the UI inventory's example and exists ONLY here: no real number is ever seeded (Q7).

const FREE_FEATURES = [
  { featureKey: 'EXAMS_PER_DAY', enabled: true, limit: 3 },
  { featureKey: 'MISTAKE_PRACTICE_SESSIONS_PER_DAY', enabled: true, limit: 3 },
  { featureKey: 'PRACTICE_CHECKS_PER_DAY', enabled: true, limit: 20 },
  { featureKey: 'BOOKMARK_MAX', enabled: true, limit: 200 },
  { featureKey: 'MODEL_TEST_ACCESS', enabled: false, limit: null },
] as const;
const PREMIUM_FEATURES = [
  { featureKey: 'EXAMS_PER_DAY', enabled: true, limit: null },
  { featureKey: 'MISTAKE_PRACTICE_SESSIONS_PER_DAY', enabled: true, limit: null },
  { featureKey: 'PRACTICE_CHECKS_PER_DAY', enabled: true, limit: null },
  { featureKey: 'BOOKMARK_MAX', enabled: true, limit: null },
  { featureKey: 'MODEL_TEST_ACCESS', enabled: true, limit: null },
] as const;

export const MOCK_PRICING: PricingDTO = pricingSchema.parse({
  plans: [
    {
      code: 'STUDENT_FREE',
      nameBn: 'ফ্রি',
      nameEn: 'Free',
      priceBdt: 0,
      durationDays: null,
      fixedEndAt: null,
      isFree: true,
      features: FREE_FEATURES,
    },
    {
      code: 'STUDENT_PREMIUM_1M',
      nameBn: 'প্রিমিয়াম মাসিক',
      nameEn: 'Premium Monthly',
      priceBdt: 149,
      durationDays: 30,
      fixedEndAt: null,
      isFree: false,
      features: PREMIUM_FEATURES,
    },
    {
      code: 'STUDENT_PREMIUM_6M',
      nameBn: 'প্রিমিয়াম ৬ মাস',
      nameEn: 'Premium 6 Months',
      priceBdt: 499,
      durationDays: 180,
      fixedEndAt: null,
      isFree: false,
      compareAtPriceBdt: 699,
      promoBadgeBn: 'লঞ্চ অফার',
      promoBadgeEn: 'Launch offer',
      firstTimeOnly: true,
      features: PREMIUM_FEATURES,
    },
  ],
});
export const MOCK_PRICING_EMPTY: PricingDTO = pricingSchema.parse({
  plans: [MOCK_PRICING.plans[0]],
});

const CHECKOUT_BASE = {
  plan: {
    code: 'STUDENT_PREMIUM_6M',
    nameBn: 'প্রিমিয়াম ৬ মাস',
    nameEn: 'Premium 6 Months',
    priceBdt: 499,
    durationDays: 180,
    fixedEndAt: null,
  },
  account: { msisdn: '01712-345678', label: 'TestCraftEdu · পার্সোনাল' },
  referenceCode: 'HK7Q2M',
  emailVerified: true,
  etaText: null,
};
export const MOCK_CHECKOUT: CheckoutDTO = checkoutSchema.parse(CHECKOUT_BASE);
export const MOCK_CHECKOUT_UNVERIFIED: CheckoutDTO = checkoutSchema.parse({
  ...CHECKOUT_BASE,
  emailVerified: false,
});
export const MOCK_CHECKOUT_NO_ACCOUNT: CheckoutDTO = checkoutSchema.parse({
  ...CHECKOUT_BASE,
  account: null,
});

const HISTORY_ROW = {
  planCode: 'STUDENT_PREMIUM_6M',
  planNameBn: 'প্রিমিয়াম ৬ মাস',
  planNameEn: 'Premium 6 Months',
  rejectionReason: null,
  rejectionNote: null,
  entitlementEndsAt: null,
  canRetry: false,
};
export const MOCK_PAYMENTS: PaymentHistoryDTO = paymentHistorySchema.parse({
  items: [
    {
      ...HISTORY_ROW,
      id: '0192f6b0-0000-7000-8000-000000000001',
      amountBdt: 499,
      trxId: '9BH2KX4LQ1',
      status: 'PENDING',
      submittedAt: '2026-12-24T06:30:00.000Z',
    },
    {
      ...HISTORY_ROW,
      id: '0192f6b0-0000-7000-8000-000000000002',
      planCode: 'STUDENT_PREMIUM_1M',
      planNameBn: 'প্রিমিয়াম মাসিক',
      planNameEn: 'Premium Monthly',
      amountBdt: 149,
      trxId: '7QM4ZT8RW2',
      status: 'REJECTED',
      rejectionReason: 'TRX_NOT_FOUND',
      rejectionNote: 'বিকাশ স্টেটমেন্টে এই আইডি পাইনি',
      canRetry: true,
      submittedAt: '2026-12-20T09:00:00.000Z',
    },
    {
      ...HISTORY_ROW,
      id: '0192f6b0-0000-7000-8000-000000000003',
      planCode: 'STUDENT_PREMIUM_1M',
      planNameBn: 'প্রিমিয়াম মাসিক',
      planNameEn: 'Premium Monthly',
      amountBdt: 149,
      trxId: '3KD8LP5NV6',
      status: 'APPROVED',
      entitlementEndsAt: '2027-01-14T18:00:00.000Z',
      submittedAt: '2026-12-15T11:00:00.000Z',
    },
  ],
  nextCursor: null,
});

const limit = (
  featureKey: PlanLimitBody['featureKey'],
  l: number | null,
  used: number,
  reason: PlanLimitBody['reason'] = 'LIMIT_REACHED',
) => planLimitSchema.parse({ code: 'PLAN_LIMIT', featureKey, limit: l, used, reason });
export const MOCK_LIMITS = {
  bookmarks: limit('BOOKMARK_MAX', 200, 200),
  exams: limit('EXAMS_PER_DAY', 3, 3),
  mistakes: limit('MISTAKE_PRACTICE_SESSIONS_PER_DAY', 3, 3),
  'model-test': limit('MODEL_TEST_ACCESS', null, 0, 'NOT_INCLUDED'),
  'practice-checks': limit('PRACTICE_CHECKS_PER_DAY', 20, 20),
  'cq-answers': limit('CQ_ANSWER_VIEW', null, 0, 'NOT_INCLUDED'),
} as const;
