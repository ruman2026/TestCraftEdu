-- P2-S8a Plans, entitlements, manual bKash payments (PRD D.7, I.1-I.6). New tables inherit app_web/app_worker grants
-- from the default privileges set in 0007_roles; pdf_worker gets nothing. Deviations from the PRD list:
--   * FeatureUsage (new): per-day usage with no row of its own (mistake-practice sessions); PRD D.8's QuotaCounter is Phase 3.
--   * PaymentReceivingAccount.createdAt is extra; no account row is seeded (the real number is founder decision Q7).
-- FeatureKey already exists (Exam.requiredFeature, 0013) and is not recreated.

-- CreateEnum
CREATE TYPE "PlanAudience" AS ENUM ('STUDENT', 'TEACHER');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('ACTIVE', 'HIDDEN', 'RETIRED');

-- CreateEnum
CREATE TYPE "LimitPeriod" AS ENUM ('DAY', 'MONTH', 'ENTITLEMENT', 'NONE');

-- CreateEnum
CREATE TYPE "EntitlementSource" AS ENUM ('PAYMENT', 'ADMIN_GRANT', 'PROMOTION', 'REFERRAL');

-- CreateEnum
CREATE TYPE "EntitlementStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BKASH_SEND_MONEY');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REVERSED');

-- CreateEnum
CREATE TYPE "RejectionReason" AS ENUM ('TRX_NOT_FOUND', 'AMOUNT_MISMATCH', 'SENDER_MISMATCH', 'DUPLICATE', 'OTHER');

-- CreateTable
CREATE TABLE "Plan" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "audience" "PlanAudience" NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "priceBdt" INTEGER NOT NULL,
    "durationDays" INTEGER,
    "fixedEndAt" TIMESTAMPTZ(3),
    "rank" INTEGER NOT NULL,
    "isFree" BOOLEAN NOT NULL DEFAULT false,
    "isPurchasable" BOOLEAN NOT NULL DEFAULT true,
    "status" "PlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanFeatureLimit" (
    "planId" UUID NOT NULL,
    "featureKey" "FeatureKey" NOT NULL,
    "limitValue" INTEGER,
    "period" "LimitPeriod" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PlanFeatureLimit_pkey" PRIMARY KEY ("planId","featureKey")
);

-- CreateTable
CREATE TABLE "Entitlement" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "source" "EntitlementSource" NOT NULL,
    "paymentId" UUID,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "EntitlementStatus" NOT NULL DEFAULT 'ACTIVE',
    "revokedReason" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Entitlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentReceivingAccount" (
    "id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "msisdn" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentReceivingAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "receivingAccountId" UUID NOT NULL,
    "priceBdtSnapshot" INTEGER NOT NULL,
    "amountBdtClaimed" INTEGER NOT NULL,
    "senderMsisdn" TEXT NOT NULL,
    "trxId" TEXT NOT NULL,
    "userReferenceCode" TEXT NOT NULL,
    "idempotencyKey" UUID,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" "RejectionReason",
    "rejectionNote" TEXT,
    "approvalOverrideNote" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMPTZ(3),
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipHash" TEXT,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAuditLog" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" UUID,
    "before" JSONB,
    "after" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureUsage" (
    "userId" UUID NOT NULL,
    "featureKey" "FeatureKey" NOT NULL,
    "periodKey" TEXT NOT NULL,
    "refKey" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeatureUsage_pkey" PRIMARY KEY ("userId","featureKey","periodKey","refKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "Plan_code_key" ON "Plan"("code");

-- CreateIndex
CREATE INDEX "Plan_audience_status_sortOrder_idx" ON "Plan"("audience", "status", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Entitlement_paymentId_key" ON "Entitlement"("paymentId");

-- CreateIndex
CREATE INDEX "Entitlement_userId_endsAt_idx" ON "Entitlement"("userId", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Payment_method_trxId_idx" ON "Payment"("method", "trxId");

-- CreateIndex
CREATE INDEX "Payment_status_submittedAt_idx" ON "Payment"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "Payment_userId_submittedAt_idx" ON "Payment"("userId", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX "PaymentAuditLog_paymentId_createdAt_idx" ON "PaymentAuditLog"("paymentId", "createdAt");

-- AddForeignKey
ALTER TABLE "PlanFeatureLimit" ADD CONSTRAINT "PlanFeatureLimit_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_receivingAccountId_fkey" FOREIGN KEY ("receivingAccountId") REFERENCES "PaymentReceivingAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAuditLog" ADD CONSTRAINT "PaymentAuditLog_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAuditLog" ADD CONSTRAINT "PaymentAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeatureUsage" ADD CONSTRAINT "FeatureUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ───────── Raw SQL Prisma cannot express ─────────

-- Exactly one ACTIVE free plan per audience (PRD D.7).
CREATE UNIQUE INDEX one_free_plan_per_audience ON "Plan" ("audience") WHERE "isFree" AND "status" = 'ACTIVE';

-- Only PENDING/APPROVED payments reserve a trxId: REJECTED and REVERSED ones never block a resubmission
-- (PRD I.3, I.5; N.4.1 Fix #12). Two concurrent submissions of one trxId: exactly one insert wins.
CREATE UNIQUE INDEX payment_active_trx_unique ON "Payment" ("method", "trxId") WHERE "status" IN ('PENDING', 'APPROVED');

ALTER TABLE "Payment" ADD CONSTRAINT trx_format CHECK ("trxId" ~ '^[A-Z0-9]{8,12}$');
ALTER TABLE "Payment" ADD CONSTRAINT msisdn_format CHECK ("senderMsisdn" ~ '^01[3-9][0-9]{8}$');
ALTER TABLE "Payment" ADD CONSTRAINT payment_amounts_positive CHECK ("priceBdtSnapshot" >= 0 AND "amountBdtClaimed" > 0);
ALTER TABLE "Payment" ADD CONSTRAINT payment_reference_format CHECK ("userReferenceCode" ~ '^[0-9A-HJKMNP-TV-Z]{6}$');

ALTER TABLE "Plan" ADD CONSTRAINT plan_price_nonnegative CHECK ("priceBdt" >= 0);
ALTER TABLE "Plan" ADD CONSTRAINT plan_code_format CHECK ("code" ~ '^[A-Z0-9_]{3,40}$');
-- A paid plan runs for a number of days or until a fixed date, not both; a free plan has neither.
ALTER TABLE "Plan" ADD CONSTRAINT plan_duration_xor CHECK (
  ("isFree" AND "durationDays" IS NULL AND "fixedEndAt" IS NULL)
  OR (NOT "isFree" AND (("durationDays" IS NOT NULL AND "durationDays" > 0) <> ("fixedEndAt" IS NOT NULL)))
);
ALTER TABLE "PlanFeatureLimit" ADD CONSTRAINT planlimit_value_nonnegative CHECK ("limitValue" IS NULL OR "limitValue" >= 0);
ALTER TABLE "Entitlement" ADD CONSTRAINT entitlement_window CHECK ("endsAt" > "startsAt");
ALTER TABLE "PaymentAuditLog" ADD CONSTRAINT paymentaudit_action CHECK
  ("action" IN ('SUBMITTED', 'EDITED', 'APPROVED', 'REJECTED', 'REOPENED', 'REVERSED'));

-- PaymentAuditLog is append-only (PRD I.7): the trigger is the guard, REVOKE below is the boundary.
CREATE TRIGGER paymentaudit_append_only BEFORE UPDATE OR DELETE ON "PaymentAuditLog"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER paymentaudit_no_truncate BEFORE TRUNCATE ON "PaymentAuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();
REVOKE UPDATE, DELETE ON "PaymentAuditLog" FROM app_web, app_worker;
