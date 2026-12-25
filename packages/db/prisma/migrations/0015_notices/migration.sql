-- P2-S7 Notices (PRD C.11, D.5). New tables inherit app_web/app_worker grants from the default privileges set in
-- 0007_roles; pdf_worker gets nothing. Deviation from the task's field list: `audienceHscYear` carries C.11's
-- "by HSC year" audience.

-- CreateEnum
CREATE TYPE "NoticeAudience" AS ENUM ('ALL', 'STUDENTS', 'TEACHERS', 'PREMIUM', 'HSC_YEAR');

-- CreateEnum
CREATE TYPE "NoticeStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "Notice" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" "NoticeAudience" NOT NULL,
    "audienceHscYear" INTEGER,
    "startsAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMPTZ(3),
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "status" "NoticeStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoticeRead" (
    "userId" UUID NOT NULL,
    "noticeId" UUID NOT NULL,
    "readAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoticeRead_pkey" PRIMARY KEY ("userId", "noticeId")
);

-- CreateIndex
CREATE INDEX "Notice_status_startsAt_idx" ON "Notice"("status", "startsAt" DESC);
CREATE INDEX "Notice_createdById_idx" ON "Notice"("createdById");
CREATE INDEX "NoticeRead_noticeId_idx" ON "NoticeRead"("noticeId");

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "NoticeRead" ADD CONSTRAINT "NoticeRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "NoticeRead" ADD CONSTRAINT "NoticeRead_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "Notice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The HSC-year audience carries a year, and only it does; the window runs forwards; sizes are bounded.
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_audience_year_check"
  CHECK (("audience" = 'HSC_YEAR') = ("audienceHscYear" IS NOT NULL));
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_window_check"
  CHECK ("endsAt" IS NULL OR "endsAt" > "startsAt");
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_size_check"
  CHECK (char_length("title") BETWEEN 1 AND 120 AND char_length("body") BETWEEN 1 AND 2000);
