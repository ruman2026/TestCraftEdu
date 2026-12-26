-- P2-S10a: chapter preview gating, plan promo offers, practice-check limit, account anonymisation marker.
-- New columns inherit the app_web/app_worker grants from 0007_roles; no new table.
-- Deviations from the founder's request:
--   * The directory is 0019_..., not 0018_...: `0018_content_admin` already exists and migrations are applied in name order.
--   * `PRACTICE_CHECKS_PER_DAY` is only ADDED to the enum here. Postgres refuses to use a new enum value inside the
--     transaction that adds it, so no PlanFeatureLimit row is inserted in this file; `pnpm db:seed-plans` inserts the
--     missing rows (insert-only, never overwrites an admin edit), and until then the code falls back to the seed numbers
--     (Free 20 a day, paid plans unlimited) when a plan has no row for the key.
--   * `User.anonymizedAt` is extra: it makes the nightly anonymisation job idempotent and auditable.

-- AlterEnum (the new value is not used in this migration)
ALTER TYPE "FeatureKey" ADD VALUE 'PRACTICE_CHECKS_PER_DAY';

-- AlterTable
ALTER TABLE "Chapter" ADD COLUMN "freePreviewPercent" INTEGER;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN "compareAtPriceBdt" INTEGER,
ADD COLUMN "promoBadgeBn" TEXT,
ADD COLUMN "promoBadgeEn" TEXT,
ADD COLUMN "firstTimeOnly" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "anonymizedAt" TIMESTAMPTZ(3);

-- A chapter's free preview is a percentage of its public questions.
ALTER TABLE "Chapter" ADD CONSTRAINT "Chapter_freePreviewPercent_check"
  CHECK ("freePreviewPercent" IS NULL OR "freePreviewPercent" BETWEEN 0 AND 100);

-- The crossed-out price must be higher than the price charged; badges are short labels, not paragraphs.
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_compareAt_check"
  CHECK ("compareAtPriceBdt" IS NULL OR "compareAtPriceBdt" > "priceBdt");
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_promoBadge_check"
  CHECK (("promoBadgeBn" IS NULL OR char_length("promoBadgeBn") BETWEEN 1 AND 40)
     AND ("promoBadgeEn" IS NULL OR char_length("promoBadgeEn") BETWEEN 1 AND 40));

-- The free plan is never on offer.
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_free_no_promo_check"
  CHECK (NOT "isFree" OR ("compareAtPriceBdt" IS NULL AND "promoBadgeBn" IS NULL AND "promoBadgeEn" IS NULL AND NOT "firstTimeOnly"));

-- The nightly job looks for DELETED accounts whose 30 days are up and that are not yet anonymised.
CREATE INDEX "User_deleted_pending_anonymisation_idx" ON "User"("deleteRequestedAt")
  WHERE "status" = 'DELETED' AND "anonymizedAt" IS NULL;
