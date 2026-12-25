-- P2-S2 Practice (PRD D.5, C.4, C.7, C.10, K.3): per-question student state, mistakes, daily activity, and a
-- separate guest practice budget in GuestRevealCounter. New tables inherit app_web/app_worker grants from the default
-- privileges set in 0007_roles; pdf_worker gets nothing.

-- CreateEnum
CREATE TYPE "MistakeStatus" AS ENUM ('ACTIVE', 'MASTERED', 'REMOVED');

-- CreateEnum
CREATE TYPE "MistakeSource" AS ENUM ('PRACTICE', 'EXAM');

-- AlterEnum

ALTER TYPE "GuestScope" ADD VALUE 'PRACTICE_DEVICE';

-- CreateTable
CREATE TABLE "UserQuestionState" (
    "userId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "firstSeenAt" TIMESTAMPTZ(3) NOT NULL,
    "lastAnsweredAt" TIMESTAMPTZ(3),
    "lastSelectedOptionId" UUID,
    "lastWasCorrect" BOOLEAN,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "consecutiveCorrect" INTEGER NOT NULL DEFAULT 0,
    "lastVersionId" UUID,

    CONSTRAINT "UserQuestionState_pkey" PRIMARY KEY ("userId","questionId")
);

-- CreateTable
CREATE TABLE "MistakeEntry" (
    "userId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "wrongCount" INTEGER NOT NULL DEFAULT 1,
    "firstWrongAt" TIMESTAMPTZ(3) NOT NULL,
    "lastWrongAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "MistakeStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastSource" "MistakeSource" NOT NULL,

    CONSTRAINT "MistakeEntry_pkey" PRIMARY KEY ("userId","questionId")
);

-- CreateTable
CREATE TABLE "DailyActivity" (
    "userId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "answered" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "examMinutes" INTEGER NOT NULL DEFAULT 0,
    "goalMet" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DailyActivity_pkey" PRIMARY KEY ("userId","day")
);

-- CreateIndex
CREATE INDEX "UserQuestionState_userId_lastAnsweredAt_idx" ON "UserQuestionState"("userId", "lastAnsweredAt" DESC);

-- CreateIndex
CREATE INDEX "UserQuestionState_questionId_idx" ON "UserQuestionState"("questionId");

-- CreateIndex
CREATE INDEX "UserQuestionState_lastVersionId_idx" ON "UserQuestionState"("lastVersionId");

-- CreateIndex
CREATE INDEX "MistakeEntry_userId_status_lastWrongAt_idx" ON "MistakeEntry"("userId", "status", "lastWrongAt" DESC);

-- CreateIndex
CREATE INDEX "MistakeEntry_questionId_idx" ON "MistakeEntry"("questionId");

-- AddForeignKey
ALTER TABLE "UserQuestionState" ADD CONSTRAINT "UserQuestionState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserQuestionState" ADD CONSTRAINT "UserQuestionState_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserQuestionState" ADD CONSTRAINT "UserQuestionState_lastSelectedOptionId_fkey" FOREIGN KEY ("lastSelectedOptionId") REFERENCES "McqOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserQuestionState" ADD CONSTRAINT "UserQuestionState_lastVersionId_fkey" FOREIGN KEY ("lastVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MistakeEntry" ADD CONSTRAINT "MistakeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MistakeEntry" ADD CONSTRAINT "MistakeEntry_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyActivity" ADD CONSTRAINT "DailyActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The selected option must belong to the recorded version (PRD D.5, N.4.1 #8): history stays correct when a later
-- version reorders options. Mirrors the answer-key trigger of 0004.
CREATE FUNCTION user_question_state_option_version() RETURNS trigger AS $$
BEGIN
  IF NEW."lastSelectedOptionId" IS NOT NULL AND (NEW."lastVersionId" IS NULL OR NOT EXISTS (
       SELECT 1 FROM "McqOption" o
       WHERE o.id = NEW."lastSelectedOptionId" AND o."questionVersionId" = NEW."lastVersionId")) THEN
    RAISE EXCEPTION 'UserQuestionState.lastSelectedOptionId must be an option of lastVersionId'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."lastVersionId" IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM "QuestionVersion" v WHERE v.id = NEW."lastVersionId" AND v."questionId" = NEW."questionId") THEN
    RAISE EXCEPTION 'UserQuestionState.lastVersionId must be a version of questionId'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER user_question_state_option_version
  BEFORE INSERT OR UPDATE OF "lastSelectedOptionId", "lastVersionId", "questionId" ON "UserQuestionState"
  FOR EACH ROW EXECUTE FUNCTION user_question_state_option_version();

ALTER TABLE "UserQuestionState" ADD CONSTRAINT "UserQuestionState_counts_check"
  CHECK ("attempts" >= 0 AND "correctCount" >= 0 AND "correctCount" <= "attempts"
         AND "consecutiveCorrect" >= 0 AND "consecutiveCorrect" <= "correctCount");
ALTER TABLE "MistakeEntry" ADD CONSTRAINT "MistakeEntry_wrongCount_check" CHECK ("wrongCount" >= 1);
ALTER TABLE "DailyActivity" ADD CONSTRAINT "DailyActivity_counts_check"
  CHECK ("answered" >= 0 AND "correct" >= 0 AND "correct" <= "answered" AND "examMinutes" >= 0);
