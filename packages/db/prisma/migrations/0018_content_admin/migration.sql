-- P2-S9a: content admin core. New tables inherit the app_web/app_worker grants from 0007_roles; pdf_worker gets nothing.
-- PRD D.9 lists BulkAction (24-hour undo, J.5) but P1 never created it; J.7 needs a store for the duplicate review queue
-- (pairs come from import warnings and a weekly scan, and "Different" must never be suggested again).
-- Deviations from the PRD list:
--   * BulkAction also keeps `params` (what was asked, for the ADM-13 row text) and `skipped` (targets the action left
--     alone, with a reason). `targetIds` holds only the questions the action actually changed.
--   * BulkAction.actorId / undoneById and DuplicatePair.resolvedById carry no foreign key, like AuditLog.actorId, so
--     account anonymisation (PRD C.1) can never be blocked by a history row.
--   * DuplicatePair is new. Its rows are derived data about two questions, so they cascade with either question
--     (PRD D.1 allows CASCADE for pure child rows); an import rollback that deletes a question must not be blocked by
--     a suggestion about it. The pair is stored ordered (questionAId < questionBId) so a pair exists once.

-- CreateEnum
CREATE TYPE "BulkActionKind" AS ENUM ('PUBLISH', 'UNPUBLISH', 'ARCHIVE', 'MAP_CHAPTER', 'SET_RIGHTS');

-- CreateEnum
CREATE TYPE "DuplicatePairSource" AS ENUM ('IMPORT', 'SCAN');

-- CreateEnum
CREATE TYPE "DuplicatePairStatus" AS ENUM ('OPEN', 'MERGED', 'VARIANT', 'DISMISSED');

-- CreateTable
CREATE TABLE "BulkAction" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "kind" "BulkActionKind" NOT NULL,
    "targetIds" UUID[],
    "params" JSONB NOT NULL DEFAULT '{}',
    "inverse" JSONB NOT NULL,
    "skipped" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneAt" TIMESTAMPTZ(3),
    "undoneById" UUID,

    CONSTRAINT "BulkAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuplicatePair" (
    "id" UUID NOT NULL,
    "questionAId" UUID NOT NULL,
    "questionBId" UUID NOT NULL,
    "similarity" DECIMAL(4,3) NOT NULL,
    "source" "DuplicatePairSource" NOT NULL,
    "status" "DuplicatePairStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" UUID,
    "resolvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DuplicatePair_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BulkAction_createdAt_idx" ON "BulkAction"("createdAt");

-- CreateIndex
CREATE INDEX "BulkAction_actorId_createdAt_idx" ON "BulkAction"("actorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DuplicatePair_questionAId_questionBId_key" ON "DuplicatePair"("questionAId", "questionBId");

-- CreateIndex
CREATE INDEX "DuplicatePair_questionBId_idx" ON "DuplicatePair"("questionBId");

-- CreateIndex
CREATE INDEX "DuplicatePair_status_id_idx" ON "DuplicatePair"("status", "id");

-- AddForeignKey
ALTER TABLE "DuplicatePair" ADD CONSTRAINT "DuplicatePair_questionAId_fkey" FOREIGN KEY ("questionAId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuplicatePair" ADD CONSTRAINT "DuplicatePair_questionBId_fkey" FOREIGN KEY ("questionBId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A bulk action touches 1..100 questions (the admin page size, PRD L.3).
ALTER TABLE "BulkAction" ADD CONSTRAINT "BulkAction_targets_check"
  CHECK (cardinality("targetIds") BETWEEN 1 AND 100);

-- A pair is stored once, smaller id first, and never pairs a question with itself.
ALTER TABLE "DuplicatePair" ADD CONSTRAINT "DuplicatePair_ordered_check"
  CHECK ("questionAId" < "questionBId");

-- Scores are similarities in 0..1.
ALTER TABLE "DuplicatePair" ADD CONSTRAINT "DuplicatePair_similarity_check"
  CHECK ("similarity" >= 0 AND "similarity" <= 1);
