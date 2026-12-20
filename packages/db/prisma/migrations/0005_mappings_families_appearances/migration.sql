-- CreateEnum
CREATE TYPE "VariantType" AS ENUM ('EXACT_REPEAT', 'REWORDED', 'OPTIONS_CHANGED', 'NUMBERS_CHANGED', 'CONCEPT_SAME');

-- CreateEnum
CREATE TYPE "ExamSourceKind" AS ENUM ('HSC_BOARD', 'SSC_BOARD', 'ADMISSION', 'TEST_EXAM', 'MODEL_TEST', 'OTHER');

-- CreateEnum
CREATE TYPE "ExamSection" AS ENUM ('MCQ', 'CQ', 'COMBINED');

-- CreateEnum
CREATE TYPE "MappingSource" AS ENUM ('IMPORT', 'EDITOR', 'AI_SUGGESTED_ACCEPTED');

-- CreateEnum
CREATE TYPE "AppearanceVerification" AS ENUM ('UNVERIFIED', 'HUMAN_CHECKED', 'VERIFIED');

-- CreateEnum
CREATE TYPE "FamilyStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ExamSourceStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "QuestionAcademicMapping" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "chapterId" UUID NOT NULL,
    "topicId" UUID,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "source" "MappingSource" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionAcademicMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionFamily" (
    "id" UUID NOT NULL,
    "familyKey" TEXT NOT NULL,
    "titleBn" TEXT,
    "titleEn" TEXT,
    "primaryChapterId" UUID,
    "representativeQuestionId" UUID,
    "status" "FamilyStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionFamily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyMember" (
    "id" UUID NOT NULL,
    "familyId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "variantType" "VariantType" NOT NULL,
    "addedById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamSource" (
    "id" UUID NOT NULL,
    "examBodyId" UUID NOT NULL,
    "levelId" UUID NOT NULL,
    "curriculumVersionId" UUID,
    "examKind" "ExamSourceKind" NOT NULL,
    "examYear" INTEGER NOT NULL,
    "subjectId" UUID NOT NULL,
    "paperId" UUID,
    "section" "ExamSection" NOT NULL,
    "setCode" TEXT,
    "unitCode" TEXT,
    "sessionLabel" TEXT,
    "examDate" DATE,
    "syllabusVariantId" UUID,
    "expectedQuestionCount" INTEGER,
    "citation" TEXT,
    "status" "ExamSourceStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionAppearance" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "printedVersionId" UUID NOT NULL,
    "examSourceId" UUID NOT NULL,
    "questionNumberLabel" TEXT NOT NULL,
    "sortKey" INTEGER NOT NULL,
    "marks" DECIMAL(5,2),
    "citation" TEXT,
    "verificationStatus" "AppearanceVerification" NOT NULL DEFAULT 'UNVERIFIED',
    "createdById" UUID NOT NULL,
    "importBatchId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionAppearance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuestionAcademicMapping_chapterId_questionId_idx" ON "QuestionAcademicMapping"("chapterId", "questionId");

-- CreateIndex
CREATE INDEX "QuestionAcademicMapping_topicId_idx" ON "QuestionAcademicMapping"("topicId");

-- CreateIndex
CREATE INDEX "QuestionAcademicMapping_questionId_idx" ON "QuestionAcademicMapping"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionFamily_familyKey_key" ON "QuestionFamily"("familyKey");

-- CreateIndex
CREATE UNIQUE INDEX "FamilyMember_questionId_key" ON "FamilyMember"("questionId");

-- CreateIndex
CREATE INDEX "FamilyMember_familyId_idx" ON "FamilyMember"("familyId");

-- CreateIndex
CREATE INDEX "ExamSource_examBodyId_examYear_paperId_idx" ON "ExamSource"("examBodyId", "examYear", "paperId");

-- CreateIndex
CREATE INDEX "ExamSource_subjectId_idx" ON "ExamSource"("subjectId");

-- CreateIndex
CREATE INDEX "ExamSource_syllabusVariantId_idx" ON "ExamSource"("syllabusVariantId");

-- CreateIndex
CREATE INDEX "QuestionAppearance_questionId_idx" ON "QuestionAppearance"("questionId");

-- CreateIndex
CREATE INDEX "QuestionAppearance_examSourceId_sortKey_idx" ON "QuestionAppearance"("examSourceId", "sortKey");

-- CreateIndex
CREATE INDEX "QuestionAppearance_printedVersionId_idx" ON "QuestionAppearance"("printedVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionAppearance_examSourceId_questionId_key" ON "QuestionAppearance"("examSourceId", "questionId");

-- AddForeignKey
ALTER TABLE "QuestionAcademicMapping" ADD CONSTRAINT "QuestionAcademicMapping_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAcademicMapping" ADD CONSTRAINT "QuestionAcademicMapping_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAcademicMapping" ADD CONSTRAINT "QuestionAcademicMapping_topicId_chapterId_fkey" FOREIGN KEY ("topicId", "chapterId") REFERENCES "Topic"("id", "chapterId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionFamily" ADD CONSTRAINT "QuestionFamily_primaryChapterId_fkey" FOREIGN KEY ("primaryChapterId") REFERENCES "Chapter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionFamily" ADD CONSTRAINT "QuestionFamily_representativeQuestionId_fkey" FOREIGN KEY ("representativeQuestionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionFamily" ADD CONSTRAINT "QuestionFamily_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FamilyMember" ADD CONSTRAINT "FamilyMember_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "QuestionFamily"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FamilyMember" ADD CONSTRAINT "FamilyMember_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FamilyMember" ADD CONSTRAINT "FamilyMember_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSource" ADD CONSTRAINT "ExamSource_examBodyId_fkey" FOREIGN KEY ("examBodyId") REFERENCES "ExamBody"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSource" ADD CONSTRAINT "ExamSource_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSource" ADD CONSTRAINT "ExamSource_curriculumVersionId_fkey" FOREIGN KEY ("curriculumVersionId") REFERENCES "CurriculumVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSource" ADD CONSTRAINT "ExamSource_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSource" ADD CONSTRAINT "ExamSource_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSource" ADD CONSTRAINT "ExamSource_syllabusVariantId_fkey" FOREIGN KEY ("syllabusVariantId") REFERENCES "SyllabusVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT "QuestionAppearance_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT "QuestionAppearance_printedVersionId_fkey" FOREIGN KEY ("printedVersionId") REFERENCES "QuestionVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT "QuestionAppearance_examSourceId_fkey" FOREIGN KEY ("examSourceId") REFERENCES "ExamSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT "QuestionAppearance_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ═════════ P1-S5 hand-written SQL (PRD D.4; DATABASE_SCHEMA.md §2, §2.1, §2.2) ═════════

-- ───────── Mappings (D.4.4) ─────────
-- The composite FK (topicId, chapterId) -> Topic(id, chapterId) proves the topic belongs to the chapter
-- (MATCH SIMPLE skips it for a NULL topic), so no trigger is needed.
CREATE UNIQUE INDEX mapping_unique ON "QuestionAcademicMapping"
  ("questionId", "chapterId", COALESCE("topicId", '00000000-0000-0000-0000-000000000000'::uuid));
CREATE UNIQUE INDEX mapping_one_primary ON "QuestionAcademicMapping" ("questionId") WHERE "isPrimary";

-- ───────── Families (D.4.1) ─────────
ALTER TABLE "QuestionFamily" ADD CONSTRAINT family_key_format
  CHECK ("familyKey" ~ '^[a-z0-9][a-z0-9-]{4,78}[a-z0-9]$');

-- The representative must be a member of its own family. A new family has no members yet, so it starts NULL.
CREATE FUNCTION family_representative_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."representativeQuestionId" IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM "FamilyMember" m
       WHERE m."familyId" = NEW.id AND m."questionId" = NEW."representativeQuestionId") THEN
    RAISE EXCEPTION 'FAMILY_REPRESENTATIVE_NOT_MEMBER: the representative must be a member of the family'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER family_representative BEFORE INSERT OR UPDATE OF "representativeQuestionId" ON "QuestionFamily"
  FOR EACH ROW EXECUTE FUNCTION family_representative_check();

-- Removing or moving the representative member is refused here; the application first calls
-- release_family_member() in the same transaction (PRD D.4.1). A member's question never changes.
CREATE FUNCTION family_member_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."questionId" IS DISTINCT FROM OLD."questionId" THEN
    RAISE EXCEPTION 'FAMILY_MEMBER_QUESTION_IMMUTABLE: remove the member and add the other question'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' OR NEW."familyId" IS DISTINCT FROM OLD."familyId" THEN
    IF EXISTS (SELECT 1 FROM "QuestionFamily" f
               WHERE f.id = OLD."familyId" AND f."representativeQuestionId" = OLD."questionId") THEN
      RAISE EXCEPTION 'FAMILY_REPRESENTATIVE_REMOVAL: reassign the representative first (release_family_member)'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER family_member_guard BEFORE UPDATE OR DELETE ON "FamilyMember"
  FOR EACH ROW EXECUTE FUNCTION family_member_guard();

-- Reassign the representative to the remaining member with the most verified appearances (ties: oldest
-- member), or clear it when no member remains. Call BEFORE deleting or moving the FamilyMember row.
CREATE FUNCTION release_family_member(p_question uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE fam uuid;
BEGIN
  SELECT "familyId" INTO fam FROM "FamilyMember" WHERE "questionId" = p_question;
  IF fam IS NULL THEN RETURN; END IF;
  UPDATE "QuestionFamily" f SET "representativeQuestionId" = (
      SELECT m."questionId" FROM "FamilyMember" m
      LEFT JOIN "QuestionAppearance" a
        ON a."questionId" = m."questionId" AND a."verificationStatus" <> 'UNVERIFIED'
      WHERE m."familyId" = fam AND m."questionId" <> p_question
      GROUP BY m.id, m."questionId", m."createdAt"
      ORDER BY count(a.id) DESC, m."createdAt" ASC, m.id ASC
      LIMIT 1)
  WHERE f.id = fam AND f."representativeQuestionId" = p_question;
END $$;

-- ───────── Exam sources (D.4.2) ─────────
CREATE UNIQUE INDEX examsource_natural_key ON "ExamSource"
  ("examBodyId", "examKind", "examYear", COALESCE("paperId", '00000000-0000-0000-0000-000000000000'::uuid),
   "section", COALESCE("setCode", ''), COALESCE("unitCode", ''));
-- One canonical board paper: printed sets are not separate sources.
ALTER TABLE "ExamSource" ADD CONSTRAINT board_paper_no_set
  CHECK ("examKind" NOT IN ('HSC_BOARD', 'SSC_BOARD') OR "setCode" IS NULL);
ALTER TABLE "ExamSource" ADD CONSTRAINT examsource_text_not_blank CHECK (
  ("setCode" IS NULL OR btrim("setCode") <> '') AND ("unitCode" IS NULL OR btrim("unitCode") <> ''));
ALTER TABLE "ExamSource" ADD CONSTRAINT examsource_expected_count_positive
  CHECK ("expectedQuestionCount" IS NULL OR "expectedQuestionCount" > 0);

-- The paper, curriculum version, level and short syllabus must all describe the same subject.
CREATE FUNCTION examsource_consistency() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE subj_cv uuid; cv_level uuid; var_cv uuid;
BEGIN
  SELECT s."curriculumVersionId" INTO subj_cv FROM "Subject" s WHERE s.id = NEW."subjectId";
  IF NEW."paperId" IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM "Paper" p WHERE p.id = NEW."paperId" AND p."subjectId" = NEW."subjectId") THEN
    RAISE EXCEPTION 'EXAMSOURCE_INCONSISTENT: paper does not belong to subject' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."curriculumVersionId" IS NOT NULL AND NEW."curriculumVersionId" IS DISTINCT FROM subj_cv THEN
    RAISE EXCEPTION 'EXAMSOURCE_INCONSISTENT: curriculum version does not match the subject'
      USING ERRCODE = 'check_violation';
  END IF;
  SELECT c."levelId" INTO cv_level FROM "CurriculumVersion" c WHERE c.id = subj_cv;
  IF NEW."levelId" IS DISTINCT FROM cv_level THEN
    RAISE EXCEPTION 'EXAMSOURCE_INCONSISTENT: level does not match the subject' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."syllabusVariantId" IS NOT NULL THEN
    SELECT v."curriculumVersionId" INTO var_cv FROM "SyllabusVariant" v WHERE v.id = NEW."syllabusVariantId";
    IF var_cv IS DISTINCT FROM subj_cv THEN
      RAISE EXCEPTION 'EXAMSOURCE_INCONSISTENT: syllabus variant belongs to another curriculum version'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER examsource_consistency BEFORE INSERT OR UPDATE ON "ExamSource"
  FOR EACH ROW EXECUTE FUNCTION examsource_consistency();

-- Once a source has appearances its identity cannot change (it would silently re-label history).
-- Citation, session label, date, short syllabus, expected count and status stay editable.
CREATE FUNCTION examsource_freeze_keys() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."examBodyId", NEW."examKind", NEW."examYear", NEW."subjectId", NEW."paperId", NEW."section",
      NEW."setCode", NEW."unitCode", NEW."levelId", NEW."curriculumVersionId")
     IS DISTINCT FROM
     (OLD."examBodyId", OLD."examKind", OLD."examYear", OLD."subjectId", OLD."paperId", OLD."section",
      OLD."setCode", OLD."unitCode", OLD."levelId", OLD."curriculumVersionId")
     AND EXISTS (SELECT 1 FROM "QuestionAppearance" a WHERE a."examSourceId" = OLD.id) THEN
    RAISE EXCEPTION 'EXAMSOURCE_KEY_IMMUTABLE: a source with appearances keeps its identity'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER examsource_freeze_keys BEFORE UPDATE ON "ExamSource"
  FOR EACH ROW EXECUTE FUNCTION examsource_freeze_keys();

-- ───────── Appearances (D.4.3) ─────────
-- DEFERRABLE so a reorder can swap two sort keys inside one transaction (SET CONSTRAINTS ... DEFERRED).
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT "QuestionAppearance_examSourceId_sortKey_key"
  UNIQUE ("examSourceId", "sortKey") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT appearance_label_present CHECK (btrim("questionNumberLabel") <> '');
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT appearance_sortkey_positive CHECK ("sortKey" >= 1);
ALTER TABLE "QuestionAppearance" ADD CONSTRAINT appearance_marks_nonneg CHECK ("marks" IS NULL OR "marks" >= 0);

-- The printed version is a version of the same question; an MCQ never appears in a CQ paper (and the
-- reverse); question and source never change after insert. Adding to an ARCHIVED source is refused.
CREATE FUNCTION appearance_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE q_type "QuestionType"; src_section "ExamSection"; src_status "ExamSourceStatus";
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW."questionId" IS DISTINCT FROM OLD."questionId"
                           OR NEW."examSourceId" IS DISTINCT FROM OLD."examSourceId") THEN
    RAISE EXCEPTION 'APPEARANCE_KEY_IMMUTABLE: remove the appearance and add another'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "QuestionVersion" v
                 WHERE v.id = NEW."printedVersionId" AND v."questionId" = NEW."questionId") THEN
    RAISE EXCEPTION 'APPEARANCE_INCONSISTENT: printedVersionId is not a version of this question'
      USING ERRCODE = 'check_violation';
  END IF;
  SELECT q."type" INTO q_type FROM "Question" q WHERE q.id = NEW."questionId";
  SELECT s."section", s."status" INTO src_section, src_status FROM "ExamSource" s WHERE s.id = NEW."examSourceId";
  IF src_section <> 'COMBINED' AND src_section::text <> q_type::text THEN
    RAISE EXCEPTION 'APPEARANCE_INCONSISTENT: a % question cannot appear in a % source', q_type, src_section
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' AND src_status = 'ARCHIVED' THEN
    RAISE EXCEPTION 'EXAMSOURCE_ARCHIVED: cannot add an appearance to an archived source'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER appearance_guard BEFORE INSERT OR UPDATE ON "QuestionAppearance"
  FOR EACH ROW EXECUTE FUNCTION appearance_guard();

-- ───────── Import rollback of one unreferenced question (PRD E.8 step 6; DATABASE_SCHEMA.md §2.2) ─────────
-- The application decides "referenced" first and archives instead. Deviation from the draft: the question is
-- set to DRAFT in the same UPDATE that clears currentVersionId (Question_visible_has_version would reject
-- clearing it on a PUBLISHED question). Appearances of OTHER batches are not touched, so the final DELETE
-- fails on the foreign key if any remain. EXECUTE is revoked from PUBLIC; the worker role is granted it
-- when the roles migration lands (no roles exist yet).
CREATE FUNCTION rollback_delete_question(p_question uuid, p_batch uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM set_config('app.allow_version_delete', 'on', true);   -- transaction-local
  UPDATE "Question" SET "currentVersionId" = NULL, "status" = 'DRAFT' WHERE id = p_question;
  DELETE FROM "QuestionAppearance" WHERE "questionId" = p_question AND "importBatchId" = p_batch;
  DELETE FROM "QuestionAcademicMapping" WHERE "questionId" = p_question;
  PERFORM release_family_member(p_question);
  DELETE FROM "FamilyMember" WHERE "questionId" = p_question;
  DELETE FROM "McqAnswerKey"        WHERE "questionVersionId" IN (SELECT id FROM "QuestionVersion" WHERE "questionId" = p_question);
  DELETE FROM "OptionExplanation"   WHERE "questionVersionId" IN (SELECT id FROM "QuestionVersion" WHERE "questionId" = p_question);
  DELETE FROM "McqOption"           WHERE "questionVersionId" IN (SELECT id FROM "QuestionVersion" WHERE "questionId" = p_question);
  DELETE FROM "QuestionExplanation" WHERE "questionVersionId" IN (SELECT id FROM "QuestionVersion" WHERE "questionId" = p_question);
  DELETE FROM "CqSubQuestionAnswer" WHERE "subQuestionId" IN (
      SELECT s.id FROM "CqSubQuestion" s JOIN "QuestionVersion" v ON v.id = s."questionVersionId" WHERE v."questionId" = p_question);
  DELETE FROM "CqSubQuestion"       WHERE "questionVersionId" IN (SELECT id FROM "QuestionVersion" WHERE "questionId" = p_question);
  DELETE FROM "QuestionVersionAsset" WHERE "questionVersionId" IN (SELECT id FROM "QuestionVersion" WHERE "questionId" = p_question);
  DELETE FROM "QuestionSearch"      WHERE "questionId" = p_question;
  DELETE FROM "QuestionVersion"     WHERE "questionId" = p_question;
  DELETE FROM "Question"            WHERE id = p_question;
END $$;
REVOKE ALL ON FUNCTION rollback_delete_question(uuid, uuid) FROM PUBLIC;
