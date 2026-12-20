-- CreateEnum
CREATE TYPE "NodeStatus" AS ENUM ('ACTIVE', 'HIDDEN', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ExamBodyType" AS ENUM ('EDUCATION_BOARD', 'UNIVERSITY', 'INSTITUTION', 'PLATFORM');

-- CreateTable
CREATE TABLE "Level" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Level_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CurriculumVersion" (
    "id" UUID NOT NULL,
    "levelId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "effectiveFromYear" INTEGER NOT NULL,
    "effectiveToYear" INTEGER,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CurriculumVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudyGroup" (
    "id" UUID NOT NULL,
    "levelId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subject" (
    "id" UUID NOT NULL,
    "curriculumVersionId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "subjectLineageCode" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubjectGroup" (
    "subjectId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "isCompulsory" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubjectGroup_pkey" PRIMARY KEY ("subjectId","groupId")
);

-- CreateTable
CREATE TABLE "Paper" (
    "id" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "paperNo" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Paper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Chapter" (
    "id" UUID NOT NULL,
    "paperId" UUID NOT NULL,
    "chapterNo" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Chapter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Topic" (
    "id" UUID NOT NULL,
    "chapterId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamBody" (
    "id" UUID NOT NULL,
    "type" "ExamBodyType" NOT NULL,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamBody_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyllabusVariant" (
    "id" UUID NOT NULL,
    "curriculumVersionId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "appliesToExamYears" INTEGER[],
    "status" "NodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyllabusVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyllabusVariantItem" (
    "id" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "chapterId" UUID NOT NULL,
    "topicId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyllabusVariantItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EditorSubjectAssignment" (
    "userId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EditorSubjectAssignment_pkey" PRIMARY KEY ("userId","subjectId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Level_code_key" ON "Level"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Level_slug_key" ON "Level"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "CurriculumVersion_levelId_code_key" ON "CurriculumVersion"("levelId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "StudyGroup_levelId_code_key" ON "StudyGroup"("levelId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_curriculumVersionId_code_key" ON "Subject"("curriculumVersionId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_curriculumVersionId_slug_key" ON "Subject"("curriculumVersionId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Paper_subjectId_paperNo_key" ON "Paper"("subjectId", "paperNo");

-- CreateIndex
CREATE UNIQUE INDEX "Paper_subjectId_slug_key" ON "Paper"("subjectId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Chapter_paperId_chapterNo_key" ON "Chapter"("paperId", "chapterNo");

-- CreateIndex
CREATE UNIQUE INDEX "Chapter_paperId_slug_key" ON "Chapter"("paperId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_chapterId_slug_key" ON "Topic"("chapterId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_id_chapterId_key" ON "Topic"("id", "chapterId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamBody_slug_key" ON "ExamBody"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ExamBody_type_code_key" ON "ExamBody"("type", "code");

-- CreateIndex
CREATE UNIQUE INDEX "SyllabusVariant_curriculumVersionId_code_key" ON "SyllabusVariant"("curriculumVersionId", "code");

-- User.groupId existed since 0002 as a bare column with no referent and nothing writes it; clear any
-- stray value so the new foreign key cannot fail a deploy.
UPDATE "User" SET "groupId" = NULL WHERE "groupId" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "StudyGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumVersion" ADD CONSTRAINT "CurriculumVersion_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyGroup" ADD CONSTRAINT "StudyGroup_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subject" ADD CONSTRAINT "Subject_curriculumVersionId_fkey" FOREIGN KEY ("curriculumVersionId") REFERENCES "CurriculumVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubjectGroup" ADD CONSTRAINT "SubjectGroup_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubjectGroup" ADD CONSTRAINT "SubjectGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "StudyGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Paper" ADD CONSTRAINT "Paper_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chapter" ADD CONSTRAINT "Chapter_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Topic" ADD CONSTRAINT "Topic_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusVariant" ADD CONSTRAINT "SyllabusVariant_curriculumVersionId_fkey" FOREIGN KEY ("curriculumVersionId") REFERENCES "CurriculumVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusVariantItem" ADD CONSTRAINT "SyllabusVariantItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "SyllabusVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusVariantItem" ADD CONSTRAINT "SyllabusVariantItem_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusVariantItem" ADD CONSTRAINT "SyllabusVariantItem_topicId_chapterId_fkey" FOREIGN KEY ("topicId", "chapterId") REFERENCES "Topic"("id", "chapterId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorSubjectAssignment" ADD CONSTRAINT "EditorSubjectAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorSubjectAssignment" ADD CONSTRAINT "EditorSubjectAssignment_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ═══════════ Raw SQL Prisma cannot express (PRD D.2; DATABASE_SCHEMA.md §2) ═══════════

-- Codes are import keys (QUESTION_DATA_FORMAT.md): upper-case ASCII, digits, underscore.
ALTER TABLE "Level"             ADD CONSTRAINT level_code_format    CHECK ("code" ~ '^[A-Z0-9_]{2,24}$');
ALTER TABLE "CurriculumVersion" ADD CONSTRAINT curriculum_code_format CHECK ("code" ~ '^[A-Z0-9_]{2,24}$');
ALTER TABLE "StudyGroup"        ADD CONSTRAINT studygroup_code_format CHECK ("code" ~ '^[A-Z0-9_]{2,24}$');
ALTER TABLE "Subject"           ADD CONSTRAINT subject_code_format  CHECK ("code" ~ '^[A-Z0-9_]{2,24}$');
ALTER TABLE "ExamBody"          ADD CONSTRAINT exambody_code_format CHECK ("code" ~ '^[A-Z0-9_]{2,24}$');
ALTER TABLE "SyllabusVariant"   ADD CONSTRAINT variant_code_format  CHECK ("code" ~ '^[A-Z0-9_]{2,24}$');

-- Slugs appear in public URLs: lower-case ASCII words joined by single hyphens.
ALTER TABLE "Level"    ADD CONSTRAINT level_slug_format    CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "Subject"  ADD CONSTRAINT subject_slug_format  CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "Paper"    ADD CONSTRAINT paper_slug_format    CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "Chapter"  ADD CONSTRAINT chapter_slug_format  CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "Topic"    ADD CONSTRAINT topic_slug_format    CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "ExamBody" ADD CONSTRAINT exambody_slug_format CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- Names are never blank (both languages are required).
ALTER TABLE "Level"             ADD CONSTRAINT level_names_present    CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "CurriculumVersion" ADD CONSTRAINT curriculum_names_present CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "StudyGroup"        ADD CONSTRAINT studygroup_names_present CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "Subject"           ADD CONSTRAINT subject_names_present  CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "Paper"             ADD CONSTRAINT paper_names_present    CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "Chapter"           ADD CONSTRAINT chapter_names_present  CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "Topic"             ADD CONSTRAINT topic_names_present    CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "ExamBody"          ADD CONSTRAINT exambody_names_present CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');
ALTER TABLE "SyllabusVariant"   ADD CONSTRAINT variant_names_present  CHECK (btrim("nameBn") <> '' AND btrim("nameEn") <> '');

ALTER TABLE "CurriculumVersion" ADD CONSTRAINT curriculum_year_order
  CHECK ("effectiveToYear" IS NULL OR "effectiveToYear" >= "effectiveFromYear");
ALTER TABLE "Paper"   ADD CONSTRAINT paper_no_range   CHECK ("paperNo" >= 0);
ALTER TABLE "Chapter" ADD CONSTRAINT chapter_no_range CHECK ("chapterNo" >= 1);

-- One current curriculum per level (founder decision, P1-S3): effectiveToYear NULL means "current".
CREATE UNIQUE INDEX curriculum_one_current_per_level ON "CurriculumVersion" ("levelId") WHERE "effectiveToYear" IS NULL;

-- Short syllabus inclusion list: (variant, chapter, topic-or-whole-chapter) is unique.
CREATE UNIQUE INDEX syllabus_item_unique ON "SyllabusVariantItem"
  ("variantId", "chapterId", COALESCE("topicId", '00000000-0000-0000-0000-000000000000'::uuid));

-- Foreign-key lookups the tree and the guards use.
CREATE INDEX "SyllabusVariantItem_chapterId_idx" ON "SyllabusVariantItem" ("chapterId");
CREATE INDEX "EditorSubjectAssignment_subjectId_idx" ON "EditorSubjectAssignment" ("subjectId");
CREATE INDEX "SubjectGroup_groupId_idx" ON "SubjectGroup" ("groupId");

-- ── Immutable keys (founder decision Q4): code, paperNo, chapterNo, slug AND every parent FK. ──
-- Freezing the parent columns matters: otherwise re-parenting by UPDATE would bypass the insert-time
-- triggers below and silently change public URLs. To "move" a node, archive it and create a new one.
CREATE FUNCTION academic_freeze_keys() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE col text;
BEGIN
  FOREACH col IN ARRAY TG_ARGV LOOP
    IF (to_jsonb(NEW) -> col) IS DISTINCT FROM (to_jsonb(OLD) -> col) THEN
      RAISE EXCEPTION 'ACADEMIC_KEY_IMMUTABLE: %.% cannot be changed after creation', TG_TABLE_NAME, col
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER level_freeze    BEFORE UPDATE ON "Level"             FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('code', 'slug');
CREATE TRIGGER curriculum_freeze BEFORE UPDATE ON "CurriculumVersion" FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('levelId', 'code');
CREATE TRIGGER studygroup_freeze BEFORE UPDATE ON "StudyGroup"      FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('levelId', 'code');
CREATE TRIGGER subject_freeze  BEFORE UPDATE ON "Subject"           FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('curriculumVersionId', 'code', 'slug');
CREATE TRIGGER paper_freeze    BEFORE UPDATE ON "Paper"             FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('subjectId', 'paperNo', 'slug');
CREATE TRIGGER chapter_freeze  BEFORE UPDATE ON "Chapter"           FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('paperId', 'chapterNo', 'slug');
CREATE TRIGGER topic_freeze    BEFORE UPDATE ON "Topic"             FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('chapterId', 'slug');
CREATE TRIGGER exambody_freeze BEFORE UPDATE ON "ExamBody"          FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('type', 'code', 'slug');
CREATE TRIGGER variant_freeze  BEFORE UPDATE ON "SyllabusVariant"   FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('curriculumVersionId', 'code');
CREATE TRIGGER subjectgroup_freeze BEFORE UPDATE ON "SubjectGroup"  FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('subjectId', 'groupId');
CREATE TRIGGER variantitem_freeze BEFORE UPDATE ON "SyllabusVariantItem" FOR EACH ROW EXECUTE FUNCTION academic_freeze_keys('variantId', 'chapterId', 'topicId');

-- ── A subject is in groups of its own level only. ──
CREATE FUNCTION subjectgroup_same_level() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "Subject" s
      JOIN "CurriculumVersion" c ON c."id" = s."curriculumVersionId"
      JOIN "StudyGroup" g ON g."levelId" = c."levelId"
    WHERE s."id" = NEW."subjectId" AND g."id" = NEW."groupId"
  ) THEN
    RAISE EXCEPTION 'SUBJECT_GROUP_LEVEL_MISMATCH: subject and group belong to different levels'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER subjectgroup_level BEFORE INSERT ON "SubjectGroup" FOR EACH ROW EXECUTE FUNCTION subjectgroup_same_level();

-- ── A variant lists chapters of its own curriculum version only (the topic-in-chapter rule is the composite FK). ──
CREATE FUNCTION variantitem_same_curriculum() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "SyllabusVariant" v
      JOIN "Chapter" ch ON ch."id" = NEW."chapterId"
      JOIN "Paper" p ON p."id" = ch."paperId"
      JOIN "Subject" s ON s."id" = p."subjectId"
    WHERE v."id" = NEW."variantId" AND s."curriculumVersionId" = v."curriculumVersionId"
  ) THEN
    RAISE EXCEPTION 'VARIANT_ITEM_CURRICULUM_MISMATCH: chapter is not in the variant''s curriculum version'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER variantitem_curriculum BEFORE INSERT ON "SyllabusVariantItem" FOR EACH ROW EXECUTE FUNCTION variantitem_same_curriculum();

-- ── A single paper (paperNo 0) never coexists with numbered papers (1, 2). ──
-- Cannot be a CHECK (it spans rows). The parent Subject row is locked first so two concurrent inserts
-- (a single paper and a 1st paper) serialize instead of both passing the check.
CREATE FUNCTION paper_single_exclusive() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "Subject" WHERE "id" = NEW."subjectId" FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM "Paper" p
    WHERE p."subjectId" = NEW."subjectId" AND ((NEW."paperNo" = 0) <> (p."paperNo" = 0))
  ) THEN
    RAISE EXCEPTION 'PAPER_SINGLE_EXCLUSIVE: a subject has either one single paper (0) or numbered papers, not both'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER paper_single BEFORE INSERT ON "Paper" FOR EACH ROW EXECUTE FUNCTION paper_single_exclusive();
