-- Integrity queries after a restore (PRD M.11, DEPLOYMENT §9). Read-only; raises on the first failure.
-- Foreign keys and unique constraints are already enforced by the restore itself.
-- versionHash recomputation needs application code: apps/worker/src/scripts/verify-version-hashes.ts.
-- Phase 2 adds the latest payment and attempt timestamps here, with those tables.
DO $$
DECLARE
  n bigint;
BEGIN
  SELECT count(*) INTO n FROM pg_constraint WHERE NOT convalidated;
  IF n > 0 THEN RAISE EXCEPTION 'verify-restore: % constraints are not validated', n; END IF;

  SELECT count(*) INTO n FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL;
  IF n > 0 THEN RAISE EXCEPTION 'verify-restore: % unfinished migrations', n; END IF;

  SELECT count(*) INTO n FROM "Question" q JOIN "QuestionVersion" v ON v.id = q."currentVersionId"
   WHERE v."questionId" <> q.id;
  IF n > 0 THEN RAISE EXCEPTION 'verify-restore: % questions point at another question''s version', n; END IF;

  SELECT count(*) INTO n FROM "Question" WHERE status = 'PUBLISHED' AND "currentVersionId" IS NULL;
  IF n > 0 THEN RAISE EXCEPTION 'verify-restore: % published questions without a version', n; END IF;

  SELECT count(*) INTO n FROM "McqAnswerKey" k JOIN "McqOption" o ON o.id = k."correctOptionId"
   WHERE o."questionVersionId" <> k."questionVersionId";
  IF n > 0 THEN RAISE EXCEPTION 'verify-restore: % answer keys point at another version''s option', n; END IF;
END $$;
SELECT 'verify-restore: integrity queries passed';
