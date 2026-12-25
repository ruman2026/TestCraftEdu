-- P2-S5 Mistake reports (PRD C.8, D.5, L.4). New tables inherit app_web/app_worker grants from the default privileges set
-- in 0007_roles; pdf_worker gets nothing.

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('WRONG_ANSWER', 'WRONG_EXPLANATION', 'TYPO', 'BROKEN_FORMULA_OR_IMAGE', 'WRONG_CHAPTER', 'DUPLICATE', 'COPYRIGHT', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'FIXED', 'REJECTED', 'DUPLICATE');

-- CreateTable
CREATE TABLE "MistakeReport" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "questionVersionId" UUID NOT NULL,
    "userId" UUID,
    "guestFingerprint" TEXT,
    "category" "ReportCategory" NOT NULL,
    "comment" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" UUID,
    "resolvedAt" TIMESTAMPTZ(3),
    "resolutionNote" TEXT,
    "fixedInVersionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MistakeReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MistakeReport_status_createdAt_idx" ON "MistakeReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MistakeReport_questionId_idx" ON "MistakeReport"("questionId");

-- CreateIndex
CREATE INDEX "MistakeReport_userId_createdAt_idx" ON "MistakeReport"("userId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "MistakeReport" ADD CONSTRAINT "MistakeReport_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MistakeReport" ADD CONSTRAINT "MistakeReport_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MistakeReport" ADD CONSTRAINT "MistakeReport_fixedInVersionId_fkey" FOREIGN KEY ("fixedInVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MistakeReport" ADD CONSTRAINT "MistakeReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MistakeReport" ADD CONSTRAINT "MistakeReport_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Exactly one reporter identity: a signed-in user or a hashed guest device.
ALTER TABLE "MistakeReport" ADD CONSTRAINT "MistakeReport_reporter_check"
  CHECK (("userId" IS NOT NULL) <> ("guestFingerprint" IS NOT NULL));

-- C.8: the comment is at most 500 characters.
ALTER TABLE "MistakeReport" ADD CONSTRAINT "MistakeReport_comment_len_check"
  CHECK ("comment" IS NULL OR char_length("comment") <= 500);

-- C.8: "duplicate reports by the same user on the same question while open are merged". One live (OPEN or IN_REVIEW)
-- row per reporter and question; the application upserts into it, the index is what holds under concurrency.
CREATE UNIQUE INDEX "MistakeReport_live_user_key" ON "MistakeReport"("questionId", "userId")
  WHERE "userId" IS NOT NULL AND "status" IN ('OPEN', 'IN_REVIEW');
CREATE UNIQUE INDEX "MistakeReport_live_guest_key" ON "MistakeReport"("questionId", "guestFingerprint")
  WHERE "guestFingerprint" IS NOT NULL AND "status" IN ('OPEN', 'IN_REVIEW');
