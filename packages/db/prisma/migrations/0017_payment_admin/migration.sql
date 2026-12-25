-- P2-S8b: admin payments. New columns inherit the app_web/app_worker grants from 0007_roles.
-- Deviation from the PRD list: PRD I.4 requires "an in-app notice to that user", but C.11's audiences are broadcast
-- only. `USER` + `audienceUserId` adds a one-person audience; nothing else about notices changes.

-- AlterEnum (the new value is not used in this migration: Postgres refuses that inside one transaction)
ALTER TYPE "NoticeAudience" ADD VALUE 'USER';

-- AlterTable
ALTER TABLE "Notice" ADD COLUMN "audienceUserId" UUID;

-- CreateIndex
CREATE INDEX "Notice_audienceUserId_idx" ON "Notice"("audienceUserId");

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_audienceUserId_fkey" FOREIGN KEY ("audienceUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The target user is set exactly for the USER audience (text cast: see the note above).
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_audience_user_check"
  CHECK (("audience"::text = 'USER') = ("audienceUserId" IS NOT NULL));
