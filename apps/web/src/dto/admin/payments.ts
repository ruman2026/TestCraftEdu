import { z } from 'zod';

// P2-S8b admin payments, plans, receiving accounts and entitlements (PRD I.1, I.4, I.6, J.9). Every response is built
// from an explicit Prisma `select` and parsed by one of these `.strict()` schemas. The sender number is masked in lists
// and complete only in the detail DTO (PRD I.10). Nothing here carries an IP hash or a payment body.

export const ADMIN_PAYMENTS_PAGE_SIZE = 25;
export const ADMIN_PAYMENTS_MAX_PAGE_SIZE = 100;

const paymentStatus = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REVERSED']);
export const rejectionReasonEnum = z.enum([
  'TRX_NOT_FOUND',
  'AMOUNT_MISMATCH',
  'SENDER_MISMATCH',
  'DUPLICATE',
  'OTHER',
]);
export type RejectionReasonValue = z.infer<typeof rejectionReasonEnum>;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const paymentListQuery = z
  .object({
    status: paymentStatus.optional(),
    q: z.string().trim().min(1).max(80).optional(),
    from: day.optional(),
    to: day.optional(),
    cursor: z.string().max(200).optional(),
    // Above the admin maximum is CLAMPED by listPayments, not rejected (PRD L.3); the bound here only stops absurd input.
    limit: z.coerce.number().int().min(1).max(10_000).optional(),
  })
  .strict();
export type PaymentListQuery = z.infer<typeof paymentListQuery>;

export const paymentRowSchema = z
  .object({
    id: z.uuid(),
    status: paymentStatus,
    planCode: z.string(),
    planNameBn: z.string(),
    expectedBdt: z.number().int(),
    claimedBdt: z.number().int(),
    /** claimed - expected: negative means underpaid, positive means overpaid. */
    differenceBdt: z.number().int(),
    senderMasked: z.string(),
    trxId: z.string(),
    referenceCode: z.string(),
    userEmail: z.string(),
    submittedAt: z.iso.datetime(),
    /** This transaction id was rejected on an earlier payment ("আগে বাতিল"). */
    previouslyRejected: z.boolean(),
  })
  .strict();
export type PaymentRowDTO = z.infer<typeof paymentRowSchema>;

export const paymentListSchema = z
  .object({
    items: z.array(paymentRowSchema).max(ADMIN_PAYMENTS_MAX_PAGE_SIZE),
    nextCursor: z.string().max(200).nullable(),
  })
  .strict();
export type PaymentListDTO = z.infer<typeof paymentListSchema>;

const change = z
  .object({ field: z.string(), from: z.string().nullable(), to: z.string().nullable() })
  .strict();

export const paymentDetailSchema = z
  .object({
    id: z.uuid(),
    status: paymentStatus,
    method: z.literal('BKASH_SEND_MONEY'),
    plan: z
      .object({ id: z.uuid(), code: z.string(), nameBn: z.string(), priceBdt: z.number().int() })
      .strict(),
    expectedBdt: z.number().int(),
    claimedBdt: z.number().int(),
    senderMsisdn: z.string(),
    trxId: z.string(),
    referenceCode: z.string(),
    submittedAt: z.iso.datetime(),
    rejectionReason: rejectionReasonEnum.nullable(),
    rejectionNote: z.string().nullable(),
    approvalOverrideNote: z.string().nullable(),
    reviewedByName: z.string().nullable(),
    reviewedAt: z.iso.datetime().nullable(),
    user: z
      .object({
        id: z.uuid(),
        displayName: z.string(),
        email: z.string(),
        emailVerified: z.boolean(),
      })
      .strict(),
    receivingAccount: z.object({ msisdn: z.string(), label: z.string() }).strict(),
    entitlement: z
      .object({
        id: z.uuid(),
        status: z.enum(['ACTIVE', 'REVOKED']),
        startsAt: z.iso.datetime(),
        endsAt: z.iso.datetime(),
      })
      .strict()
      .nullable(),
    /** Other payments of the same user, newest first (at most 10). */
    pastPayments: z
      .array(
        z
          .object({
            id: z.uuid(),
            planNameBn: z.string(),
            claimedBdt: z.number().int(),
            status: paymentStatus,
            submittedAt: z.iso.datetime(),
          })
          .strict(),
      )
      .max(10),
    /** Earlier rejections of this transaction id (PRD I.3 step 4). */
    earlierRejections: z
      .array(z.object({ id: z.uuid(), reason: rejectionReasonEnum.nullable() }).strict())
      .max(5),
    audit: z
      .array(
        z
          .object({
            id: z.uuid(),
            action: z.string(),
            actorName: z.string().nullable(),
            note: z.string().nullable(),
            changes: z.array(change).max(20),
            createdAt: z.iso.datetime(),
          })
          .strict(),
      )
      .max(200),
    /** Plans the edit drawer (OV-38) can switch to. */
    editablePlans: z
      .array(
        z.object({ code: z.string(), nameBn: z.string(), priceBdt: z.number().int() }).strict(),
      )
      .max(50),
  })
  .strict();
export type PaymentDetailDTO = z.infer<typeof paymentDetailSchema>;

// ───────── commands ─────────

const note = z.string().trim().max(500);
export const approveInput = z.object({ overrideReason: note.optional() }).strict();
export const rejectInput = z
  .object({ reason: rejectionReasonEnum, note: note.optional() })
  .strict();
export const editPaymentInput = z
  .object({
    planCode: z.string().min(3).max(40).optional(),
    amountBdtClaimed: z.number().int().min(1).max(9_999_999).optional(),
    note: note.optional(),
  })
  .strict();
export const reverseInput = z.object({ reason: note.min(1) }).strict();
export const reopenInput = z.object({ note: note.optional() }).strict();
export const paymentIdParam = z.object({ paymentId: z.uuid() }).strict();

// ───────── plans ─────────

const featureKey = z.enum([
  'GUEST_EXPLANATION_VIEWS',
  'EXAMS_PER_DAY',
  'MODEL_TEST_ACCESS',
  'MISTAKE_PRACTICE_SESSIONS_PER_DAY',
  'BOOKMARK_MAX',
  'CQ_ANSWER_VIEW',
  'ANALYTICS_ADVANCED',
  'PDF_PAPER_GENERATION',
  'TEACHER_PRIVATE_QUESTIONS_MAX',
  'TEACHER_ONLINE_EXAMS_PER_MONTH',
  'PRACTICE_CHECKS_PER_DAY',
]);
export const limitPeriod = z.enum(['DAY', 'MONTH', 'ENTITLEMENT', 'NONE']);
export const featureLimitInput = z
  .object({
    featureKey,
    /** null = unlimited. */
    limitValue: z.number().int().min(0).max(1_000_000).nullable(),
    period: limitPeriod,
    enabled: z.boolean(),
  })
  .strict();
export type FeatureLimitInput = z.infer<typeof featureLimitInput>;

const planStatus = z.enum(['ACTIVE', 'HIDDEN', 'RETIRED']);
const badge = z.string().trim().min(1).max(40);
/** Promo offer (P2-S10a, ADM-18). The crossed-out price must be above the price charged: checked on the merged values. */
const promoFields = {
  compareAtPriceBdt: z.number().int().min(1).max(9_999_999).nullable(),
  promoBadgeBn: badge.nullable(),
  promoBadgeEn: badge.nullable(),
  firstTimeOnly: z.boolean(),
};
const planFields = {
  nameBn: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  priceBdt: z.number().int().min(0).max(9_999_999),
  durationDays: z.number().int().min(1).max(3_650).nullable(),
  fixedEndAt: z.iso.datetime().nullable(),
  rank: z.number().int().min(0).max(1_000),
  isPurchasable: z.boolean(),
  status: planStatus,
  sortOrder: z.number().int().min(0).max(10_000),
};
export const createPlanInput = z
  .object({
    code: z.string().regex(/^[A-Z0-9_]{3,40}$/),
    audience: z.enum(['STUDENT', 'TEACHER']),
    ...planFields,
    compareAtPriceBdt: promoFields.compareAtPriceBdt.default(null),
    promoBadgeBn: promoFields.promoBadgeBn.default(null),
    promoBadgeEn: promoFields.promoBadgeEn.default(null),
    firstTimeOnly: promoFields.firstTimeOnly.default(false),
    limits: z.array(featureLimitInput).max(20).default([]),
  })
  .strict();
export type CreatePlanInput = z.infer<typeof createPlanInput>;
export const updatePlanInput = z
  .object({ ...planFields, ...promoFields, limits: z.array(featureLimitInput).max(20) })
  .partial()
  .strict();
export type UpdatePlanInput = z.infer<typeof updatePlanInput>;
export const planIdParam = z.object({ planId: z.uuid() }).strict();

export const planRowSchema = z
  .object({
    id: z.uuid(),
    code: z.string(),
    audience: z.enum(['STUDENT', 'TEACHER']),
    nameBn: z.string(),
    nameEn: z.string(),
    priceBdt: z.number().int(),
    durationDays: z.number().int().nullable(),
    fixedEndAt: z.iso.datetime().nullable(),
    rank: z.number().int(),
    isFree: z.boolean(),
    isPurchasable: z.boolean(),
    status: planStatus,
    sortOrder: z.number().int(),
    compareAtPriceBdt: z.number().int().nullable(),
    promoBadgeBn: z.string().nullable(),
    promoBadgeEn: z.string().nullable(),
    firstTimeOnly: z.boolean(),
  })
  .strict();
export type PlanRowDTO = z.infer<typeof planRowSchema>;
export const planListSchema = z.object({ items: z.array(planRowSchema).max(100) }).strict();
export type PlanListDTO = z.infer<typeof planListSchema>;
export const planDetailSchema = planRowSchema
  .extend({
    limits: z
      .array(
        z
          .object({
            featureKey,
            limitValue: z.number().int().nullable(),
            period: limitPeriod,
            enabled: z.boolean(),
          })
          .strict(),
      )
      .max(20),
  })
  .strict();
export type PlanDetailDTO = z.infer<typeof planDetailSchema>;

// ───────── receiving accounts ─────────

export const accountInput = z
  .object({
    msisdn: z.string().trim().min(1).max(32),
    label: z.string().trim().min(1).max(80),
    isActive: z.boolean(),
  })
  .strict();
export const accountPatchInput = accountInput.partial().strict();
export const accountIdParam = z.object({ id: z.uuid() }).strict();
export const accountRowSchema = z
  .object({
    id: z.uuid(),
    method: z.literal('BKASH_SEND_MONEY'),
    msisdn: z.string(),
    label: z.string(),
    isActive: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .strict();
export type AccountRowDTO = z.infer<typeof accountRowSchema>;
export const accountListSchema = z.object({ items: z.array(accountRowSchema).max(100) }).strict();
export type AccountListDTO = z.infer<typeof accountListSchema>;

// ───────── entitlements ─────────

export const grantEntitlementInput = z
  .object({
    planCode: z.string().min(3).max(40),
    /** Both or neither: with neither, the window follows the stacking rule (PRD I.6). */
    startsAt: z.iso.datetime().optional(),
    endsAt: z.iso.datetime().optional(),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();
export const revokeEntitlementInput = z
  .object({ reason: z.string().trim().min(1).max(500) })
  .strict();
export const userIdParam = z.object({ userId: z.uuid() }).strict();
export const entitlementIdParam = z.object({ id: z.uuid() }).strict();
