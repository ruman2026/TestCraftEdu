-- P2-S6a Core exam engine (PRD D.6, G). Exam, ExamQuestion, ExamAttempt, AttemptItem and attempt_one_open already
-- exist (0009_guest_limits_exam_core); this migration adds the answer, event and correction-notice tables and the
-- AttemptItem snapshot immutability trigger. New tables inherit app_web/app_worker grants from the default privileges
-- set in 0007_roles; pdf_worker gets nothing.

-- CreateTable
CREATE TABLE "AttemptAnswer" (
    "attemptItemId" UUID NOT NULL,
    "selectedOptionId" UUID,
    "deviceId" TEXT NOT NULL,
    "leaseEpoch" INTEGER NOT NULL,
    "clientSeq" INTEGER NOT NULL,
    "adjustedAnsweredAt" TIMESTAMPTZ(3) NOT NULL,
    "serverReceivedAt" TIMESTAMPTZ(3) NOT NULL,
    "isCorrect" BOOLEAN,
    "awardedMarks" DECIMAL(5,2),

    CONSTRAINT "AttemptAnswer_pkey" PRIMARY KEY ("attemptItemId")
);

-- CreateTable
CREATE TABLE "AttemptEvent" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttemptEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttemptCorrectionNotice" (
    "attemptItemId" UUID NOT NULL,
    "newVersionId" UUID NOT NULL,
    "kind" "ChangeKind" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttemptCorrectionNotice_pkey" PRIMARY KEY ("attemptItemId","newVersionId")
);

-- CreateIndex
CREATE INDEX "AttemptAnswer_selectedOptionId_idx" ON "AttemptAnswer"("selectedOptionId");

-- CreateIndex
CREATE INDEX "AttemptEvent_attemptId_idx" ON "AttemptEvent"("attemptId");

-- CreateIndex
CREATE INDEX "AttemptEvent_createdAt_idx" ON "AttemptEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AttemptCorrectionNotice_newVersionId_idx" ON "AttemptCorrectionNotice"("newVersionId");

-- AddForeignKey
ALTER TABLE "AttemptAnswer" ADD CONSTRAINT "AttemptAnswer_attemptItemId_fkey" FOREIGN KEY ("attemptItemId") REFERENCES "AttemptItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptAnswer" ADD CONSTRAINT "AttemptAnswer_selectedOptionId_fkey" FOREIGN KEY ("selectedOptionId") REFERENCES "McqOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptEvent" ADD CONSTRAINT "AttemptEvent_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptCorrectionNotice" ADD CONSTRAINT "AttemptCorrectionNotice_attemptItemId_fkey" FOREIGN KEY ("attemptItemId") REFERENCES "AttemptItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptCorrectionNotice" ADD CONSTRAINT "AttemptCorrectionNotice_newVersionId_fkey" FOREIGN KEY ("newVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The attempt snapshot never changes after creation (PRD D.6 "Snapshot rule"). forbid_mutation() comes from 0002;
-- DELETE passes only inside the privileged import-rollback function (app.allow_version_delete).
CREATE TRIGGER attemptitem_immutable BEFORE UPDATE OR DELETE ON "AttemptItem"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

ALTER TABLE "AttemptAnswer" ADD CONSTRAINT attemptanswer_seq_range CHECK ("clientSeq" >= 0 AND "leaseEpoch" >= 1);

-- A selected option must belong to the version pinned by the attempt item (PRD D.6 AttemptAnswer; defence in depth,
-- the app resolves the option from the item's own optionOrder first).
CREATE OR REPLACE FUNCTION check_attempt_answer_option() RETURNS trigger AS $$
BEGIN
  IF NEW."selectedOptionId" IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM "AttemptItem" i JOIN "McqOption" o ON o."questionVersionId" = i."questionVersionId"
       WHERE i.id = NEW."attemptItemId" AND o.id = NEW."selectedOptionId") THEN
    RAISE EXCEPTION 'selectedOptionId does not belong to the attempt item''s version';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER attemptanswer_option_check BEFORE INSERT OR UPDATE ON "AttemptAnswer"
  FOR EACH ROW EXECUTE FUNCTION check_attempt_answer_option();
