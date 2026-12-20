-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('MCQ', 'CQ');

-- CreateEnum
CREATE TYPE "QuestionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'HIDDEN_PENDING_REVIEW', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RightsStatus" AS ENUM ('UNKNOWN', 'ORIGINAL', 'OFFICIAL_EXAM_PAPER', 'LICENSED', 'TEACHER_OWNED', 'THIRD_PARTY_UNLICENSED');

-- CreateEnum
CREATE TYPE "SourceType" AS ENUM ('BOARD_PAPER', 'UNIVERSITY_PAPER', 'TEXTBOOK', 'GUIDE_BOOK', 'TEST_PAPER', 'TEAM_ORIGINAL', 'OTHER');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'AI_TRIAGED', 'HUMAN_CHECKED', 'VERIFIED');

-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');

-- CreateEnum
CREATE TYPE "AiTriage" AS ENUM ('GREEN', 'YELLOW', 'RED', 'NOT_RUN');

-- CreateEnum
CREATE TYPE "ChangeKind" AS ENUM ('INITIAL', 'TYPO', 'ANSWER_KEY_CORRECTION', 'EXPLANATION', 'FORMATTING', 'OTHER');

-- CreateEnum
CREATE TYPE "McqFormat" AS ENUM ('STANDARD', 'MULTIPLE_COMPLETION');

-- CreateEnum
CREATE TYPE "ContentOrigin" AS ENUM ('HUMAN', 'AI_DRAFTED', 'AI_DRAFTED_HUMAN_EDITED');

-- CreateEnum
CREATE TYPE "CqLabel" AS ENUM ('KA', 'KHA', 'GA', 'GHA');

-- CreateEnum
CREATE TYPE "CognitiveLevel" AS ENUM ('KNOWLEDGE', 'COMPREHENSION', 'APPLICATION', 'HIGHER_ABILITY');

-- CreateTable
CREATE TABLE "Question" (
    "id" UUID NOT NULL,
    "publicCode" TEXT NOT NULL,
    "type" "QuestionType" NOT NULL,
    "importKey" TEXT,
    "currentVersionId" UUID,
    "status" "QuestionStatus" NOT NULL DEFAULT 'DRAFT',
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "rightsStatus" "RightsStatus" NOT NULL DEFAULT 'UNKNOWN',
    "sourceType" "SourceType",
    "sourceNote" TEXT,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "ownerTeacherId" UUID,
    "examOnly" BOOLEAN NOT NULL DEFAULT false,
    "stimulusGroupId" UUID,
    "stimulusOrder" INTEGER,
    "createdById" UUID NOT NULL,
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StimulusGroup" (
    "id" UUID NOT NULL,
    "titleBn" TEXT,
    "bodySource" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "contentHash" CHAR(64) NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StimulusGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionVersion" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "language" "ContentLanguage" NOT NULL,
    "stemSource" TEXT NOT NULL,
    "stemHtml" TEXT NOT NULL,
    "searchText" TEXT NOT NULL,
    "duplicateHash" CHAR(64) NOT NULL,
    "versionHash" CHAR(64) NOT NULL,
    "mcqFormat" "McqFormat",
    "stimulusGroupId" UUID,
    "difficulty" "Difficulty",
    "defaultMarks" DECIMAL(5,2) NOT NULL,
    "aiTriage" "AiTriage" NOT NULL DEFAULT 'NOT_RUN',
    "aiTriageCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "humanCheckedBy" TEXT,
    "humanCheckedAt" TIMESTAMPTZ(3),
    "changeNote" TEXT,
    "changeKind" "ChangeKind" NOT NULL,
    "createdById" UUID NOT NULL,
    "importBatchId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McqOption" (
    "id" UUID NOT NULL,
    "questionVersionId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "bodySource" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "searchText" TEXT NOT NULL,

    CONSTRAINT "McqOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McqAnswerKey" (
    "questionVersionId" UUID NOT NULL,
    "correctOptionId" UUID NOT NULL,

    CONSTRAINT "McqAnswerKey_pkey" PRIMARY KEY ("questionVersionId")
);

-- CreateTable
CREATE TABLE "QuestionExplanation" (
    "questionVersionId" UUID NOT NULL,
    "tier" INTEGER NOT NULL,
    "conceptSource" TEXT,
    "conceptHtml" TEXT,
    "reasoningSource" TEXT,
    "reasoningHtml" TEXT,
    "misconceptionSource" TEXT,
    "misconceptionHtml" TEXT,
    "sourceRef" TEXT,
    "origin" "ContentOrigin" NOT NULL,
    "generatorLabel" TEXT,
    "styleGuideVersion" TEXT,

    CONSTRAINT "QuestionExplanation_pkey" PRIMARY KEY ("questionVersionId")
);

-- CreateTable
CREATE TABLE "OptionExplanation" (
    "id" UUID NOT NULL,
    "questionVersionId" UUID NOT NULL,
    "optionId" UUID NOT NULL,
    "noteSource" TEXT NOT NULL,
    "noteHtml" TEXT NOT NULL,

    CONSTRAINT "OptionExplanation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CqSubQuestion" (
    "id" UUID NOT NULL,
    "questionVersionId" UUID NOT NULL,
    "label" "CqLabel" NOT NULL,
    "position" INTEGER NOT NULL,
    "promptSource" TEXT NOT NULL,
    "promptHtml" TEXT NOT NULL,
    "marks" DECIMAL(4,2) NOT NULL,
    "cognitiveLevel" "CognitiveLevel",

    CONSTRAINT "CqSubQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CqSubQuestionAnswer" (
    "subQuestionId" UUID NOT NULL,
    "answerSource" TEXT NOT NULL,
    "answerHtml" TEXT NOT NULL,
    "origin" "ContentOrigin" NOT NULL,
    "sourceRef" TEXT,

    CONSTRAINT "CqSubQuestionAnswer_pkey" PRIMARY KEY ("subQuestionId")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" UUID NOT NULL,
    "r2Key" TEXT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "mimeType" TEXT NOT NULL,
    "widthPx" INTEGER,
    "heightPx" INTEGER,
    "bytes" INTEGER NOT NULL,
    "altTextBn" TEXT,
    "altTextEn" TEXT,
    "rightsNote" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionVersionAsset" (
    "questionVersionId" UUID NOT NULL,
    "assetId" UUID NOT NULL,

    CONSTRAINT "QuestionVersionAsset_pkey" PRIMARY KEY ("questionVersionId","assetId")
);

-- CreateTable
CREATE TABLE "QuestionSearch" (
    "questionId" UUID NOT NULL,
    "currentVersionId" UUID NOT NULL,
    "type" "QuestionType" NOT NULL,
    "subjectIds" UUID[],
    "chapterIds" UUID[],
    "topicIds" UUID[],
    "examBodyIds" UUID[],
    "years" INTEGER[],
    "latestYear" INTEGER,
    "syllabusVariantIds" UUID[],
    "searchText" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL,

    CONSTRAINT "QuestionSearch_pkey" PRIMARY KEY ("questionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Question_publicCode_key" ON "Question"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "Question_importKey_key" ON "Question"("importKey");

-- CreateIndex
CREATE UNIQUE INDEX "Question_currentVersionId_key" ON "Question"("currentVersionId");

-- CreateIndex
CREATE INDEX "Question_status_type_idx" ON "Question"("status", "type");

-- CreateIndex
CREATE INDEX "Question_stimulusGroupId_stimulusOrder_idx" ON "Question"("stimulusGroupId", "stimulusOrder");

-- CreateIndex
CREATE INDEX "StimulusGroup_contentHash_idx" ON "StimulusGroup"("contentHash");

-- CreateIndex
CREATE INDEX "QuestionVersion_duplicateHash_idx" ON "QuestionVersion"("duplicateHash");

-- CreateIndex
CREATE INDEX "QuestionVersion_questionId_versionHash_idx" ON "QuestionVersion"("questionId", "versionHash");

-- CreateIndex
CREATE INDEX "QuestionVersion_stimulusGroupId_idx" ON "QuestionVersion"("stimulusGroupId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionVersion_questionId_versionNo_key" ON "QuestionVersion"("questionId", "versionNo");

-- CreateIndex
CREATE UNIQUE INDEX "McqOption_questionVersionId_position_key" ON "McqOption"("questionVersionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "McqAnswerKey_correctOptionId_key" ON "McqAnswerKey"("correctOptionId");

-- CreateIndex
CREATE UNIQUE INDEX "OptionExplanation_optionId_key" ON "OptionExplanation"("optionId");

-- CreateIndex
CREATE INDEX "OptionExplanation_questionVersionId_idx" ON "OptionExplanation"("questionVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "CqSubQuestion_questionVersionId_label_key" ON "CqSubQuestion"("questionVersionId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "CqSubQuestion_questionVersionId_position_key" ON "CqSubQuestion"("questionVersionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_r2Key_key" ON "MediaAsset"("r2Key");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_sha256_key" ON "MediaAsset"("sha256");

-- CreateIndex
CREATE INDEX "QuestionVersionAsset_assetId_idx" ON "QuestionVersionAsset"("assetId");

-- CreateIndex
CREATE INDEX "QuestionSearch_isPublic_idx" ON "QuestionSearch"("isPublic");

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_stimulusGroupId_fkey" FOREIGN KEY ("stimulusGroupId") REFERENCES "StimulusGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_ownerTeacherId_fkey" FOREIGN KEY ("ownerTeacherId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StimulusGroup" ADD CONSTRAINT "StimulusGroup_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_stimulusGroupId_fkey" FOREIGN KEY ("stimulusGroupId") REFERENCES "StimulusGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McqOption" ADD CONSTRAINT "McqOption_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McqAnswerKey" ADD CONSTRAINT "McqAnswerKey_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McqAnswerKey" ADD CONSTRAINT "McqAnswerKey_correctOptionId_fkey" FOREIGN KEY ("correctOptionId") REFERENCES "McqOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionExplanation" ADD CONSTRAINT "QuestionExplanation_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OptionExplanation" ADD CONSTRAINT "OptionExplanation_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OptionExplanation" ADD CONSTRAINT "OptionExplanation_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "McqOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CqSubQuestion" ADD CONSTRAINT "CqSubQuestion_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CqSubQuestionAnswer" ADD CONSTRAINT "CqSubQuestionAnswer_subQuestionId_fkey" FOREIGN KEY ("subQuestionId") REFERENCES "CqSubQuestion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersionAsset" ADD CONSTRAINT "QuestionVersionAsset_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVersionAsset" ADD CONSTRAINT "QuestionVersionAsset_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionSearch" ADD CONSTRAINT "QuestionSearch_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionSearch" ADD CONSTRAINT "QuestionSearch_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ───────── Raw SQL Prisma cannot express (DATABASE_SCHEMA §2) ─────────

-- Trigram search (PRD L.8). Index creation is below; the extension must exist first.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ── Question: identity, formats, visibility invariants ──
ALTER TABLE "Question" ADD CONSTRAINT "Question_publicCode_format"
  CHECK ("publicCode" ~ '^Q[0-9A-HJKMNP-TV-Z]{6}$');
ALTER TABLE "Question" ADD CONSTRAINT "Question_importKey_format"
  CHECK ("importKey" IS NULL OR "importKey" ~ '^[a-z0-9][a-z0-9-]{4,78}[a-z0-9]$');
-- Members of a stimulus block are MCQs and carry an order; the order is unique inside the block.
ALTER TABLE "Question" ADD CONSTRAINT stimulus_order_required
  CHECK (("stimulusGroupId" IS NULL) = ("stimulusOrder" IS NULL));
ALTER TABLE "Question" ADD CONSTRAINT "Question_stimulus_mcq_only"
  CHECK ("stimulusGroupId" IS NULL OR "type" = 'MCQ');
ALTER TABLE "Question" ADD CONSTRAINT "Question_stimulusOrder_positive"
  CHECK ("stimulusOrder" IS NULL OR "stimulusOrder" >= 1);
CREATE UNIQUE INDEX question_stimulus_order ON "Question" ("stimulusGroupId", "stimulusOrder")
  WHERE "stimulusGroupId" IS NOT NULL;
CREATE INDEX question_owner_idx ON "Question" ("ownerTeacherId") WHERE "ownerTeacherId" IS NOT NULL;
-- A published (or held) question always has a current version.
ALTER TABLE "Question" ADD CONSTRAINT "Question_visible_has_version"
  CHECK ("status" IN ('DRAFT', 'ARCHIVED') OR "currentVersionId" IS NOT NULL);
-- Platform examOnly questions are never teacher-private (PRD D.3.1).
ALTER TABLE "Question" ADD CONSTRAINT "Question_examOnly_not_private"
  CHECK (NOT "examOnly" OR "ownerTeacherId" IS NULL);

-- type, publicCode and createdById never change; an importKey, once set, belongs to the question forever (E.6).
CREATE FUNCTION question_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."type" IS DISTINCT FROM OLD."type" THEN
    RAISE EXCEPTION 'QUESTION_TYPE_IMMUTABLE: a question''s type never changes (create a new question)'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."publicCode" IS DISTINCT FROM OLD."publicCode" OR NEW."createdById" IS DISTINCT FROM OLD."createdById" THEN
    RAISE EXCEPTION 'QUESTION_KEY_IMMUTABLE: publicCode and createdById cannot change'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD."importKey" IS NOT NULL AND NEW."importKey" IS DISTINCT FROM OLD."importKey" THEN
    RAISE EXCEPTION 'QUESTION_KEY_IMMUTABLE: an importKey belongs to its question forever'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER question_guard_update BEFORE UPDATE ON "Question"
  FOR EACH ROW EXECUTE FUNCTION question_guard();

-- currentVersionId must be a version of the same question.
CREATE FUNCTION question_current_version_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."currentVersionId" IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM "QuestionVersion" v WHERE v.id = NEW."currentVersionId" AND v."questionId" = NEW.id) THEN
    RAISE EXCEPTION 'currentVersionId does not belong to this question' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER question_current_version BEFORE INSERT OR UPDATE OF "currentVersionId" ON "Question"
  FOR EACH ROW EXECUTE FUNCTION question_current_version_check();

-- ── QuestionVersion and children: formats and ranges ──
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_versionNo_positive" CHECK ("versionNo" >= 1);
ALTER TABLE "QuestionVersion" ADD CONSTRAINT change_note_required
  CHECK ("versionNo" = 1 OR ("changeNote" IS NOT NULL AND length(btrim("changeNote")) > 0));
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_initial_kind"
  CHECK (("versionNo" = 1) = ("changeKind" = 'INITIAL'));
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_hash_format"
  CHECK ("duplicateHash" ~ '^[0-9a-f]{64}$' AND "versionHash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "QuestionVersion" ADD CONSTRAINT "QuestionVersion_marks_nonneg" CHECK ("defaultMarks" >= 0);
ALTER TABLE "StimulusGroup" ADD CONSTRAINT "StimulusGroup_hash_format" CHECK ("contentHash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "McqOption" ADD CONSTRAINT mcq_position_range CHECK ("position" BETWEEN 1 AND 6);
ALTER TABLE "CqSubQuestion" ADD CONSTRAINT cq_position_range CHECK ("position" BETWEEN 1 AND 4);
ALTER TABLE "CqSubQuestion" ADD CONSTRAINT "CqSubQuestion_marks_nonneg" CHECK ("marks" >= 0);
ALTER TABLE "QuestionExplanation" ADD CONSTRAINT "QuestionExplanation_tier" CHECK ("tier" IN (1, 2));
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_sha256_format" CHECK ("sha256" ~ '^[0-9a-f]{64}$');
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_bytes_range" CHECK ("bytes" > 0 AND "bytes" <= 2097152);

-- MediaAsset: the file never changes; alt text and rights note stay editable (audit-logged in the app).
CREATE FUNCTION media_asset_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."r2Key" IS DISTINCT FROM OLD."r2Key" OR NEW."sha256" IS DISTINCT FROM OLD."sha256"
     OR NEW."mimeType" IS DISTINCT FROM OLD."mimeType" OR NEW."bytes" IS DISTINCT FROM OLD."bytes"
     OR NEW."widthPx" IS DISTINCT FROM OLD."widthPx" OR NEW."heightPx" IS DISTINCT FROM OLD."heightPx"
     OR NEW."createdById" IS DISTINCT FROM OLD."createdById" THEN
    RAISE EXCEPTION 'MEDIA_FILE_IMMUTABLE: the stored file of a media asset never changes'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER media_asset_guard_update BEFORE UPDATE ON "MediaAsset"
  FOR EACH ROW EXECUTE FUNCTION media_asset_guard();

-- ── Immutability (PRD D.3.2). forbid_mutation() comes from 0002; DELETE passes only when the privileged ──
-- rollback function has set app.allow_version_delete = 'on' for its own transaction (DATABASE_SCHEMA §2.2).
-- QuestionVersionAsset is included (stricter than the PRD list): which assets a version uses is part of its content.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['QuestionVersion', 'McqOption', 'McqAnswerKey', 'QuestionExplanation',
                           'OptionExplanation', 'CqSubQuestion', 'CqSubQuestionAnswer',
                           'QuestionVersionAsset', 'StimulusGroup'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION forbid_mutation()',
                   lower(t) || '_immutable', t);
  END LOOP;
END $$;

-- ── Answer key and option notes must point at an option of the SAME version ──
CREATE FUNCTION check_answer_key() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "McqOption" o WHERE o.id = NEW."correctOptionId"
                 AND o."questionVersionId" = NEW."questionVersionId") THEN
    RAISE EXCEPTION 'correctOptionId does not belong to questionVersionId' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER mcq_answer_key_check BEFORE INSERT ON "McqAnswerKey"
  FOR EACH ROW EXECUTE FUNCTION check_answer_key();

CREATE FUNCTION check_option_note() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "McqOption" o WHERE o.id = NEW."optionId"
                 AND o."questionVersionId" = NEW."questionVersionId") THEN
    RAISE EXCEPTION 'optionId does not belong to questionVersionId' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER option_note_check BEFORE INSERT ON "OptionExplanation"
  FOR EACH ROW EXECUTE FUNCTION check_option_note();

-- ── Completeness, checked at COMMIT (deferred): rows are immutable afterwards, so a version missing an ──
-- option, key or sub-question could never be repaired. Fires on INSERT only, so the rollback function's
-- DELETEs (children first, then the version) are unaffected.
CREATE FUNCTION check_version_complete() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE qtype "QuestionType"; n int; total numeric;
BEGIN
  SELECT q."type" INTO qtype FROM "Question" q WHERE q.id = NEW."questionId";
  IF qtype = 'MCQ' THEN
    IF NEW."mcqFormat" IS NULL THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: an MCQ version needs mcqFormat' USING ERRCODE = 'check_violation';
    END IF;
    SELECT count(*) INTO n FROM "McqOption" WHERE "questionVersionId" = NEW.id;
    IF n < 2 OR n > 6 THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: an MCQ version needs 2 to 6 options, found %', n USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM "McqAnswerKey" WHERE "questionVersionId" = NEW.id) THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: an MCQ version needs an answer key' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM "CqSubQuestion" WHERE "questionVersionId" = NEW.id) THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: an MCQ version cannot have sub-questions' USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NEW."mcqFormat" IS NOT NULL OR NEW."stimulusGroupId" IS NOT NULL THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: a CQ version has no mcqFormat or stimulus' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM "McqOption" WHERE "questionVersionId" = NEW.id) THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: a CQ version cannot have options' USING ERRCODE = 'check_violation';
    END IF;
    SELECT count(*), COALESCE(sum("marks"), 0) INTO n, total FROM "CqSubQuestion" WHERE "questionVersionId" = NEW.id;
    IF n < 1 OR n > 4 THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: a CQ version needs 1 to 4 sub-questions, found %', n USING ERRCODE = 'check_violation';
    END IF;
    IF total <> NEW."defaultMarks" THEN
      RAISE EXCEPTION 'VERSION_INCOMPLETE: defaultMarks % must equal the sub-question marks %', NEW."defaultMarks", total
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER question_version_complete AFTER INSERT ON "QuestionVersion"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_version_complete();

-- ── Search table indexes (DATABASE_SCHEMA §2). Serves `$q <% "searchText"` and ILIKE for 3+ chars. ──
CREATE INDEX qsearch_trgm ON "QuestionSearch" USING gin ("searchText" gin_trgm_ops) WHERE "isPublic";
CREATE INDEX qsearch_subjects ON "QuestionSearch" USING gin ("subjectIds");
CREATE INDEX qsearch_chapters ON "QuestionSearch" USING gin ("chapterIds");
CREATE INDEX qsearch_topics ON "QuestionSearch" USING gin ("topicIds");
CREATE INDEX qsearch_bodies ON "QuestionSearch" USING gin ("examBodyIds");
CREATE INDEX qsearch_years ON "QuestionSearch" USING gin ("years");
