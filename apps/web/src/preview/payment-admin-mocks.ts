import type {
  AccountListDTO,
  PaymentDetailDTO,
  PaymentListDTO,
  PlanDetailDTO,
  PlanListDTO,
} from '@/dto/admin/payments';

// ADM-15..ADM-19 and OV-33 / OV-36..OV-41 preview data (UI_PAGE_INVENTORY mock data): "৳৪৯৯ প্রত্যাশিত · ৳৪৯৯ দাবি ·
// 9BH2KX4LQ1 · HK7Q2M · ৩ ঘণ্টা আগে", "Sender 01712345678 · trxId 9BH2KX4LQ1 · audit: SUBMITTED 21 Dec 10:14",
// "PREMIUM_6M · STUDENT · ৳৪৯৯ · ১৮০ দিন · ACTIVE", "EXAMS_PER_DAY 3 / DAY on Free", "BKASH_SEND_MONEY · 01712345678".
// Fake ids and numbers only.

const id = (n: number) => `018f0000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const ago = (hours: number) =>
  new Date(Date.UTC(2026, 11, 21, 8, 0, 0) - hours * 3_600_000).toISOString();

export const MOCK_PAYMENT_LIST: PaymentListDTO = {
  items: [
    {
      id: id(801),
      status: 'PENDING',
      planCode: 'STUDENT_PREMIUM_6M',
      planNameBn: 'প্রিমিয়াম ৬ মাস',
      expectedBdt: 499,
      claimedBdt: 499,
      differenceBdt: 0,
      senderMasked: '017••••5678',
      trxId: '9BH2KX4LQ1',
      referenceCode: 'HK7Q2M',
      userEmail: 'student1@example.com',
      submittedAt: ago(3),
      previouslyRejected: false,
    },
    {
      id: id(802),
      status: 'PENDING',
      planCode: 'STUDENT_PREMIUM_6M',
      planNameBn: 'প্রিমিয়াম ৬ মাস',
      expectedBdt: 499,
      claimedBdt: 400,
      differenceBdt: -99,
      senderMasked: '018••••3421',
      trxId: '7QM4ZT82PD',
      referenceCode: 'R3N8WC',
      userEmail: 'student2@example.com',
      submittedAt: ago(2),
      previouslyRejected: true,
    },
    {
      id: id(803),
      status: 'PENDING',
      planCode: 'STUDENT_PREMIUM_1M',
      planNameBn: 'প্রিমিয়াম ১ মাস',
      expectedBdt: 149,
      claimedBdt: 150,
      differenceBdt: 1,
      senderMasked: '019••••9902',
      trxId: '4XD9LK31AB',
      referenceCode: 'M5V2PT',
      userEmail: 'student3@example.com',
      submittedAt: ago(1),
      previouslyRejected: false,
    },
  ],
  nextCursor: null,
};

const base: PaymentDetailDTO = {
  id: id(801),
  status: 'PENDING',
  method: 'BKASH_SEND_MONEY',
  plan: { id: id(901), code: 'STUDENT_PREMIUM_6M', nameBn: 'প্রিমিয়াম ৬ মাস', priceBdt: 499 },
  expectedBdt: 499,
  claimedBdt: 499,
  senderMsisdn: '01712345678',
  trxId: '9BH2KX4LQ1',
  referenceCode: 'HK7Q2M',
  submittedAt: ago(3),
  rejectionReason: null,
  rejectionNote: null,
  approvalOverrideNote: null,
  reviewedByName: null,
  reviewedAt: null,
  user: {
    id: id(701),
    displayName: 'তানভীর হাসান',
    email: 'student1@example.com',
    emailVerified: true,
  },
  receivingAccount: { msisdn: '01700000001', label: 'ব্যক্তিগত' },
  entitlement: null,
  pastPayments: [
    {
      id: id(790),
      planNameBn: 'প্রিমিয়াম ১ মাস',
      claimedBdt: 149,
      status: 'APPROVED',
      submittedAt: ago(24 * 40),
    },
    {
      id: id(791),
      planNameBn: 'প্রিমিয়াম ১ মাস',
      claimedBdt: 149,
      status: 'REJECTED',
      submittedAt: ago(24 * 70),
    },
  ],
  earlierRejections: [],
  audit: [
    {
      id: id(851),
      action: 'SUBMITTED',
      actorName: 'তানভীর হাসান',
      note: null,
      changes: [],
      createdAt: ago(3),
    },
  ],
  editablePlans: [
    { code: 'STUDENT_PREMIUM_1M', nameBn: 'প্রিমিয়াম ১ মাস', priceBdt: 149 },
    { code: 'STUDENT_PREMIUM_6M', nameBn: 'প্রিমিয়াম ৬ মাস', priceBdt: 499 },
  ],
};

export const MOCK_PAYMENT_PENDING: PaymentDetailDTO = base;
export const MOCK_PAYMENT_UNDERPAID: PaymentDetailDTO = {
  ...base,
  claimedBdt: 400,
  earlierRejections: [{ id: id(791), reason: 'AMOUNT_MISMATCH' }],
};
export const MOCK_PAYMENT_APPROVED: PaymentDetailDTO = {
  ...base,
  status: 'APPROVED',
  reviewedByName: 'রুমান আহমেদ',
  reviewedAt: ago(1),
  entitlement: {
    id: id(861),
    status: 'ACTIVE',
    startsAt: ago(1),
    endsAt: new Date(Date.UTC(2027, 5, 19, 8, 0, 0)).toISOString(),
  },
  audit: [
    ...base.audit,
    {
      id: id(852),
      action: 'APPROVED',
      actorName: 'রুমান আহমেদ',
      note: null,
      changes: [{ field: 'status', from: 'PENDING', to: 'APPROVED' }],
      createdAt: ago(1),
    },
  ],
};
export const MOCK_PAYMENT_REJECTED: PaymentDetailDTO = {
  ...base,
  status: 'REJECTED',
  rejectionReason: 'TRX_NOT_FOUND',
  rejectionNote: 'স্টেটমেন্টে এই ট্রানজেকশন পাইনি',
  reviewedByName: 'রুমান আহমেদ',
  reviewedAt: ago(1),
  audit: [
    ...base.audit,
    {
      id: id(853),
      action: 'REJECTED',
      actorName: 'রুমান আহমেদ',
      note: 'স্টেটমেন্টে এই ট্রানজেকশন পাইনি',
      changes: [{ field: 'status', from: 'PENDING', to: 'REJECTED' }],
      createdAt: ago(1),
    },
  ],
};

const NO_PROMO = {
  compareAtPriceBdt: null,
  promoBadgeBn: null,
  promoBadgeEn: null,
  firstTimeOnly: false,
} as const;

export const MOCK_PLAN_LIST: PlanListDTO = {
  items: [
    {
      id: id(900),
      code: 'STUDENT_FREE',
      audience: 'STUDENT',
      nameBn: 'ফ্রি',
      nameEn: 'Free',
      priceBdt: 0,
      durationDays: null,
      fixedEndAt: null,
      rank: 0,
      isFree: true,
      isPurchasable: false,
      status: 'ACTIVE',
      sortOrder: 0,
      ...NO_PROMO,
    },
    {
      id: id(902),
      code: 'STUDENT_PREMIUM_1M',
      audience: 'STUDENT',
      nameBn: 'প্রিমিয়াম ১ মাস',
      nameEn: 'Premium 1 month',
      priceBdt: 149,
      durationDays: 30,
      fixedEndAt: null,
      rank: 1,
      isFree: false,
      isPurchasable: true,
      status: 'ACTIVE',
      sortOrder: 10,
      ...NO_PROMO,
    },
    {
      id: id(901),
      code: 'STUDENT_PREMIUM_6M',
      audience: 'STUDENT',
      nameBn: 'প্রিমিয়াম ৬ মাস',
      nameEn: 'Premium 6 months',
      priceBdt: 499,
      durationDays: 180,
      fixedEndAt: null,
      rank: 1,
      isFree: false,
      isPurchasable: true,
      status: 'ACTIVE',
      sortOrder: 20,
      compareAtPriceBdt: 699,
      promoBadgeBn: 'লঞ্চ অফার',
      promoBadgeEn: 'Launch offer',
      firstTimeOnly: true,
    },
    {
      id: id(903),
      code: 'STUDENT_HSC_2027',
      audience: 'STUDENT',
      nameBn: 'প্রিমিয়াম এইচএসসি ২০২৭',
      nameEn: 'Premium HSC 2027',
      priceBdt: 799,
      durationDays: null,
      fixedEndAt: '2027-06-30T17:59:59.000Z',
      rank: 2,
      isFree: false,
      isPurchasable: false,
      status: 'HIDDEN',
      sortOrder: 30,
      ...NO_PROMO,
    },
  ],
};

export const MOCK_PLAN_DETAIL: PlanDetailDTO = {
  ...(MOCK_PLAN_LIST.items[2] as PlanListDTO['items'][number]),
  limits: [
    { featureKey: 'EXAMS_PER_DAY', limitValue: null, period: 'DAY', enabled: true },
    { featureKey: 'MODEL_TEST_ACCESS', limitValue: null, period: 'NONE', enabled: true },
    { featureKey: 'BOOKMARK_MAX', limitValue: 1000, period: 'NONE', enabled: true },
    { featureKey: 'CQ_ANSWER_VIEW', limitValue: null, period: 'NONE', enabled: true },
    { featureKey: 'PRACTICE_CHECKS_PER_DAY', limitValue: null, period: 'DAY', enabled: true },
  ],
};
export const MOCK_PLAN_FREE: PlanDetailDTO = {
  ...(MOCK_PLAN_LIST.items[0] as PlanListDTO['items'][number]),
  limits: [
    { featureKey: 'EXAMS_PER_DAY', limitValue: 3, period: 'DAY', enabled: true },
    { featureKey: 'MODEL_TEST_ACCESS', limitValue: null, period: 'NONE', enabled: false },
    { featureKey: 'BOOKMARK_MAX', limitValue: 200, period: 'NONE', enabled: true },
    { featureKey: 'PRACTICE_CHECKS_PER_DAY', limitValue: 20, period: 'DAY', enabled: true },
  ],
};

export const MOCK_ACCOUNTS: AccountListDTO = {
  items: [
    {
      id: id(951),
      method: 'BKASH_SEND_MONEY',
      msisdn: '01712345678',
      label: 'পিআরএ অ্যাকাউন্ট',
      isActive: true,
      createdAt: ago(24 * 90),
    },
    {
      id: id(952),
      method: 'BKASH_SEND_MONEY',
      msisdn: '01800000002',
      label: 'ব্যক্তিগত (পুরোনো)',
      isActive: false,
      createdAt: ago(24 * 200),
    },
  ],
};
