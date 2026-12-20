
-- CreateEnum
CREATE TYPE "ImportMode" AS ENUM ('CREATE_ONLY', 'UPSERT');

-- CreateEnum
CREATE TYPE "ImportBatchStatus" AS ENUM ('VALIDATING', 'VALIDATED', 'COMMITTING', 'COMMITTED', 'PARTIAL', 'FAILED', 'ROLLED_BACK', 'DISCARDED');

-- CreateEnum
CREATE TYPE "ImportRowAction" AS ENUM ('CREATE', 'NEW_VERSION', 'SKIP_IDENTICAL', 'METADATA_ONLY', 'ERROR', 'HELD_DUPLICATE');

-- CreateEnum
CREATE TYPE "ImportDecision" AS ENUM ('SAME_ADD_APPEARANCE', 'VARIANT', 'DIFFERENT');

-- AlterTable
ALTER TABLE "StimulusGroup" ADD COLUMN     "importBatchId" UUID;

-- AlterTable
ALTER TABLE "FamilyMember" ADD COLUMN     "importBatchId" UUID;

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileSha256" CHAR(64) NOT NULL,
    "schemaVersion" TEXT NOT NULL,
    "label" TEXT,
    "mode" "ImportMode" NOT NULL,
    "status" "ImportBatchStatus" NOT NULL DEFAULT 'VALIDATING',
    "counts" JSONB NOT NULL DEFAULT '{}',
    "createdById" UUID NOT NULL,
    "committedAt" TIMESTAMPTZ(3),
    "rolledBackAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportPayload" (
    "batchId" UUID NOT NULL,
    "json" BYTEA NOT NULL,
    "assets" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportPayload_pkey" PRIMARY KEY ("batchId")
);

-- CreateTable
CREATE TABLE "ImportRow" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "importKey" TEXT NOT NULL,
    "action" "ImportRowAction" NOT NULL,
    "questionId" UUID,
    "versionId" UUID,
    "questionCode" TEXT,
    "messages" JSONB NOT NULL DEFAULT '[]',
    "decision" "ImportDecision",
    "decisionReason" TEXT,
    "committedAt" TIMESTAMPTZ(3),
    "rollbackResult" JSONB,

    CONSTRAINT "ImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImportBatch_fileSha256_idx" ON "ImportBatch"("fileSha256");

-- CreateIndex
CREATE INDEX "ImportBatch_status_idx" ON "ImportBatch"("status");

-- CreateIndex
CREATE INDEX "ImportBatch_createdAt_idx" ON "ImportBatch"("createdAt");

-- CreateIndex
CREATE INDEX "ImportRow_batchId_action_idx" ON "ImportRow"("batchId", "action");

-- CreateIndex
CREATE INDEX "ImportRow_importKey_idx" ON "ImportRow"("importKey");

-- CreateIndex
CREATE INDEX "ImportRow_questionId_idx" ON "ImportRow"("questionId");

-- CreateIndex
CREATE INDEX "ImportRow_versionId_idx" ON "ImportRow"("versionId");

-- CreateIndex
CREATE UNIQUE INDEX "ImportRow_batchId_rowIndex_key" ON "ImportRow"("batchId", "rowIndex");

-- CreateIndex
CREATE INDEX "QuestionVersion_importBatchId_idx" ON "QuestionVersion"("importBatchId");

-- CreateIndex
CREATE INDEX "FamilyMember_importBatchId_idx" ON "FamilyMember"("importBatchId");

-- CreateIndex
CREATE INDEX "QuestionAppearance_importBatchId_idx" ON "QuestionAppearance"("importBatchId");

-- AddForeignKey
ALTER TABLE "StimulusGroup" ADD CONSTRAINT "StimulusGroup_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "ImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "ImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FamilyMember" ADD CONSTRAINT "FamilyMember_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "ImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT "QuestionAppearance_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "ImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportPayload" ADD CONSTRAINT "ImportPayload_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "QuestionVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ───────── Constraints Prisma cannot express (P1-S6) ─────────
ALTER TABLE "ImportBatch" ADD CONSTRAINT "import_batch_sha_format" CHECK ("fileSha256" ~ '^[0-9a-f]{64}$');
ALTER TABLE "ImportBatch" ADD CONSTRAINT "import_batch_counts_object" CHECK (jsonb_typeof("counts") = 'object');
-- One committing batch at a time (E.8 concurrency). The pg-boss singleton queue is the first guard, this is the backstop.
CREATE UNIQUE INDEX "import_batch_one_committing" ON "ImportBatch" ((1)) WHERE "status" = 'COMMITTING';

ALTER TABLE "ImportRow" ADD CONSTRAINT "import_row_index_nonneg" CHECK ("rowIndex" >= 0);
-- The importer's decision stays on the row after it is applied (the action then shows the outcome); "create anyway" needs a reason (E.7).
ALTER TABLE "ImportRow" ADD CONSTRAINT "import_row_different_needs_reason"
  CHECK ("decision" IS DISTINCT FROM 'DIFFERENT' OR length(btrim(coalesce("decisionReason", ''))) > 0);
ALTER TABLE "ImportRow" ADD CONSTRAINT "import_row_messages_array" CHECK (jsonb_typeof("messages") = 'array');

-- ───────── Rollback helpers (PRD E.8 step 6; DATABASE_SCHEMA.md §2.2) ─────────
-- Same shape as rollback_delete_question(): SECURITY DEFINER, pinned search_path, transaction-local bypass of the
-- immutability triggers, EXECUTE revoked from PUBLIC (the worker role is granted it in the roles migration).
-- The application decides "referenced" first; if a reference was missed, the DELETE fails on its foreign key and the
-- whole transaction rolls back.

-- Removes ONE version the batch added to a pre-existing question and restores the previous current version.
CREATE FUNCTION rollback_delete_version(p_version uuid, p_batch uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  q uuid;
  no int;
  prev uuid;
BEGIN
  SELECT "questionId", "versionNo" INTO q, no FROM "QuestionVersion" WHERE id = p_version;
  IF q IS NULL THEN RAISE EXCEPTION 'ROLLBACK_VERSION_NOT_FOUND' USING ERRCODE = 'no_data_found'; END IF;
  SELECT id INTO prev FROM "QuestionVersion" WHERE "questionId" = q AND "versionNo" < no ORDER BY "versionNo" DESC LIMIT 1;
  IF prev IS NULL THEN
    RAISE EXCEPTION 'ROLLBACK_NO_PREVIOUS_VERSION: use rollback_delete_question for a version 1' USING ERRCODE = 'check_violation';
  END IF;
  PERFORM set_config('app.allow_version_delete', 'on', true);
  UPDATE "Question" SET "currentVersionId" = prev WHERE id = q AND "currentVersionId" = p_version;
  -- The search row points at the live version with a RESTRICT foreign key; the app rebuilds it afterwards.
  UPDATE "QuestionSearch" SET "currentVersionId" = prev WHERE "questionId" = q AND "currentVersionId" = p_version;
  DELETE FROM "QuestionAppearance" WHERE "printedVersionId" = p_version AND "importBatchId" = p_batch;
  DELETE FROM "McqAnswerKey"        WHERE "questionVersionId" = p_version;
  DELETE FROM "OptionExplanation"   WHERE "questionVersionId" = p_version;
  DELETE FROM "McqOption"           WHERE "questionVersionId" = p_version;
  DELETE FROM "QuestionExplanation" WHERE "questionVersionId" = p_version;
  DELETE FROM "CqSubQuestionAnswer" WHERE "subQuestionId" IN (SELECT id FROM "CqSubQuestion" WHERE "questionVersionId" = p_version);
  DELETE FROM "CqSubQuestion"       WHERE "questionVersionId" = p_version;
  DELETE FROM "QuestionVersionAsset" WHERE "questionVersionId" = p_version;
  DELETE FROM "QuestionVersion"     WHERE id = p_version;
END $$;
REVOKE ALL ON FUNCTION rollback_delete_version(uuid, uuid) FROM PUBLIC;

-- Deletes a stimulus group created by the batch, only if nothing references it. Returns whether it was deleted.
CREATE FUNCTION rollback_delete_stimulus(p_group uuid, p_batch uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE n int;
BEGIN
  IF EXISTS (SELECT 1 FROM "Question" WHERE "stimulusGroupId" = p_group)
     OR EXISTS (SELECT 1 FROM "QuestionVersion" WHERE "stimulusGroupId" = p_group) THEN
    RETURN false;
  END IF;
  PERFORM set_config('app.allow_version_delete', 'on', true);
  DELETE FROM "StimulusGroup" WHERE id = p_group AND "importBatchId" = p_batch;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END $$;
REVOKE ALL ON FUNCTION rollback_delete_stimulus(uuid, uuid) FROM PUBLIC;
