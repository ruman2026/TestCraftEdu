-- P2-S4 Personal study (PRD C.6, C.10, C.14, C.1): bookmarks, the daily goal, and the account-deletion request.
-- New tables inherit app_web/app_worker grants from the default privileges set in 0007_roles; pdf_worker gets nothing.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "dailyGoal" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN "deleteRequestedAt" TIMESTAMPTZ(3);

-- C.10: the goal is student-adjustable between 10 and 200 questions a day.
ALTER TABLE "User" ADD CONSTRAINT "User_dailyGoal_range_check" CHECK ("dailyGoal" BETWEEN 10 AND 200);

-- CreateTable
CREATE TABLE "Bookmark" (
    "userId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bookmark_pkey" PRIMARY KEY ("userId","questionId")
);

-- CreateIndex
CREATE INDEX "Bookmark_userId_createdAt_idx" ON "Bookmark"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Bookmark_questionId_idx" ON "Bookmark"("questionId");

-- AddForeignKey
ALTER TABLE "Bookmark" ADD CONSTRAINT "Bookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bookmark" ADD CONSTRAINT "Bookmark_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
