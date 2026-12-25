import { z } from 'zod';

// POST /api/payments (PRD I.3, I.5). The browser sends what the student typed; the server normalises and validates it
// (src/lib/payments/normalize.ts). Strings are length-capped before any parsing.
export const submitPaymentInput = z
  .object({
    planCode: z.string().min(3).max(40),
    senderMsisdn: z.string().min(1).max(32),
    trxId: z.string().min(1).max(32),
    amountBdt: z.union([z.number().int().positive().max(9_999_999), z.string().min(1).max(12)]),
  })
  .strict();
export type SubmitPaymentInput = z.infer<typeof submitPaymentInput>;

export const IDEMPOTENCY_HEADER = 'idempotency-key';

/** The accepted payment, as the student sees it. No receiving-account, reviewer or audit data. */
export const submittedPaymentSchema = z
  .object({
    id: z.uuid(),
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REVERSED']),
    planCode: z.string(),
    amountBdt: z.number().int(),
    trxId: z.string(),
    submittedAt: z.iso.datetime(),
    /** false when this call returned the student's own existing pending payment (idempotent resubmit). */
    created: z.boolean(),
  })
  .strict();
export type SubmittedPaymentDTO = z.infer<typeof submittedPaymentSchema>;

export const PAYMENT_HISTORY_PAGE_SIZE = 20;

export const paymentRowSchema = z
  .object({
    id: z.uuid(),
    planCode: z.string(),
    planNameBn: z.string(),
    planNameEn: z.string(),
    amountBdt: z.number().int(),
    trxId: z.string(),
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REVERSED']),
    rejectionReason: z
      .enum(['TRX_NOT_FOUND', 'AMOUNT_MISMATCH', 'SENDER_MISMATCH', 'DUPLICATE', 'OTHER'])
      .nullable(),
    /** The admin's note to the student; shown with the reason. */
    rejectionNote: z.string().max(500).nullable(),
    submittedAt: z.iso.datetime(),
    /** End of the entitlement this payment bought (approved payments only). */
    entitlementEndsAt: z.iso.datetime().nullable(),
    /** The plan can still be bought, so "আবার জমা দাও" has somewhere to go. */
    canRetry: z.boolean(),
  })
  .strict();
export const paymentHistorySchema = z
  .object({
    items: z.array(paymentRowSchema).max(PAYMENT_HISTORY_PAGE_SIZE),
    nextCursor: z.string().max(200).nullable(),
  })
  .strict();
export type PaymentHistoryDTO = z.infer<typeof paymentHistorySchema>;
export type PaymentRowDTO = z.infer<typeof paymentRowSchema>;

/** The checkout page's data (STU-16). The receiving number is a payee, not a secret: the student must see it. */
export const checkoutSchema = z
  .object({
    plan: z
      .object({
        code: z.string(),
        nameBn: z.string(),
        nameEn: z.string(),
        priceBdt: z.number().int().min(0),
        durationDays: z.number().int().nullable(),
        fixedEndAt: z.iso.datetime().nullable(),
      })
      .strict(),
    account: z.object({ msisdn: z.string(), label: z.string() }).strict().nullable(),
    referenceCode: z.string().length(6),
    emailVerified: z.boolean(),
    /** "সাধারণত ৬ ঘণ্টার মধ্যে" (admin setting `paymentVerificationEta`; default from copy when null). */
    etaText: z.string().max(120).nullable(),
  })
  .strict();
export type CheckoutDTO = z.infer<typeof checkoutSchema>;
