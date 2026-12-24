-- CreateEnum
CREATE TYPE "GuestScope" AS ENUM ('DEVICE', 'IP_RANGE');

-- CreateEnum
CREATE TYPE "ExamKind" AS ENUM ('CUSTOM', 'BOARD_PAPER', 'MODEL_TEST', 'TEACHER');

-- CreateEnum
CREATE TYPE "ExamOwnerType" AS ENUM ('STUDENT', 'PLATFORM', 'TEACHER');

-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED_EMPTY', 'VOIDED');

-- CreateEnum
CREATE TYPE "SubmitSource" AS ENUM ('USER', 'AUTO_TIMER', 'AUTO_SERVER_SWEEP');

-- CreateEnum
CREATE TYPE "FeatureKey" AS ENUM ('GUEST_EXPLANATION_VIEWS', 'EXAMS_PER_DAY', 'MODEL_TEST_ACCESS', 'MISTAKE_PRACTICE_SESSIONS_PER_DAY', 'BOOKMARK_MAX', 'CQ_ANSWER_VIEW', 'ANALYTICS_ADVANCED', 'PDF_PAPER_GENERATION', 'TEACHER_PRIVATE_QUESTIONS_MAX', 'TEACHER_ONLINE_EXAMS_PER_MONTH');

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" UUID,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "GuestRevealCounter" (
    "scopeType" "GuestScope" NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GuestRevealCounter_pkey" PRIMARY KEY ("scopeType","scopeKey","day")
);

-- CreateTable
CREATE TABLE "Exam" (
    "id" UUID NOT NULL,
    "kind" "ExamKind" NOT NULL,
    "title" TEXT NOT NULL,
    "ownerType" "ExamOwnerType" NOT NULL,
    "createdById" UUID NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "marksPerCorrect" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "negativeMarksPerWrong" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "allowNegativeTotal" BOOLEAN NOT NULL DEFAULT false,
    "shuffleQuestions" BOOLEAN NOT NULL DEFAULT true,
    "shuffleOptions" BOOLEAN NOT NULL DEFAULT true,
    "linearNavigation" BOOLEAN NOT NULL DEFAULT false,
    "windowStartAt" TIMESTAMPTZ(3),
    "windowEndAt" TIMESTAMPTZ(3),
    "resultReleaseAt" TIMESTAMPTZ(3),
    "ranked" BOOLEAN NOT NULL DEFAULT false,
    "maxAttemptsPerUser" INTEGER,
    "requiredFeature" "FeatureKey",
    "examSourceId" UUID,
    "joinCode" TEXT,
    "status" "ExamStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamQuestion" (
    "id" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "questionId" UUID NOT NULL,
    "questionVersionId" UUID NOT NULL,
    "marks" DECIMAL(5,2) NOT NULL,
    "negativeMarks" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "ExamQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamAttempt" (
    "id" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "attemptNo" INTEGER NOT NULL,
    "status" "AttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "deadlineAt" TIMESTAMPTZ(3) NOT NULL,
    "submittedAt" TIMESTAMPTZ(3),
    "submitSource" "SubmitSource",
    "submitIdempotencyKey" UUID,
    "activeDeviceId" TEXT NOT NULL,
    "leaseEpoch" INTEGER NOT NULL DEFAULT 1,
    "activeDeviceSince" TIMESTAMPTZ(3) NOT NULL,
    "lateSyncApplied" BOOLEAN NOT NULL DEFAULT false,
    "finalizedAt" TIMESTAMPTZ(3),
    "scoreTotal" DECIMAL(7,2),
    "correctCount" INTEGER,
    "wrongCount" INTEGER,
    "unansweredCount" INTEGER,
    "clientInfo" TEXT,

    CONSTRAINT "ExamAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttemptItem" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "questionId" UUID NOT NULL,
    "questionVersionId" UUID NOT NULL,
    "optionOrder" UUID[],
    "marks" DECIMAL(5,2) NOT NULL,
    "negativeMarks" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "AttemptItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GuestRevealCounter_day_idx" ON "GuestRevealCounter"("day");

-- CreateIndex
CREATE UNIQUE INDEX "Exam_joinCode_key" ON "Exam"("joinCode");

-- CreateIndex
CREATE INDEX "Exam_examSourceId_idx" ON "Exam"("examSourceId");

-- CreateIndex
CREATE INDEX "ExamQuestion_questionId_idx" ON "ExamQuestion"("questionId");

-- CreateIndex
CREATE INDEX "ExamQuestion_questionVersionId_idx" ON "ExamQuestion"("questionVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamQuestion_examId_position_key" ON "ExamQuestion"("examId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "ExamQuestion_examId_questionId_key" ON "ExamQuestion"("examId", "questionId");

-- CreateIndex
CREATE INDEX "ExamAttempt_userId_startedAt_idx" ON "ExamAttempt"("userId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "ExamAttempt_status_deadlineAt_idx" ON "ExamAttempt"("status", "deadlineAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExamAttempt_examId_userId_attemptNo_key" ON "ExamAttempt"("examId", "userId", "attemptNo");

-- CreateIndex
CREATE INDEX "AttemptItem_questionId_idx" ON "AttemptItem"("questionId");

-- CreateIndex
CREATE INDEX "AttemptItem_questionVersionId_idx" ON "AttemptItem"("questionVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "AttemptItem_attemptId_position_key" ON "AttemptItem"("attemptId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "AttemptItem_attemptId_questionId_key" ON "AttemptItem"("attemptId", "questionId");

-- AddForeignKey
ALTER TABLE "AppSetting" ADD CONSTRAINT "AppSetting_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_examSourceId_fkey" FOREIGN KEY ("examSourceId") REFERENCES "ExamSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamAttempt" ADD CONSTRAINT "ExamAttempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamAttempt" ADD CONSTRAINT "ExamAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptItem" ADD CONSTRAINT "AttemptItem_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptItem" ADD CONSTRAINT "AttemptItem_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptItem" ADD CONSTRAINT "AttemptItem_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Not expressible in Prisma (DATABASE_SCHEMA.md §SQL): one open attempt per user and exam (PRD G.7), and sane counters.
CREATE UNIQUE INDEX "attempt_one_open" ON "ExamAttempt" ("examId", "userId") WHERE status = 'IN_PROGRESS';
ALTER TABLE "GuestRevealCounter" ADD CONSTRAINT "guest_reveal_count_nonneg" CHECK ("count" >= 0);
-- The IN_EXAM guard looks attempts up by (questionId) then status; AttemptItem(questionId) is indexed above.
