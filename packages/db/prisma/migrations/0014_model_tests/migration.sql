-- P2-S6b Model tests (PRD D.6, G.1). No table changes: Exam and ExamQuestion exist since 0009. This adds the
-- publish-time immutability of ExamQuestion: once an exam leaves DRAFT, its question list and pinned versions never
-- change (UPDATE and DELETE are refused). INSERT after publish is refused only for admin-authored kinds (MODEL_TEST,
-- TEACHER); custom and board-paper exams are created PUBLISHED with their rows in the same transaction.
CREATE OR REPLACE FUNCTION examquestion_guard() RETURNS trigger AS $$
DECLARE
  parent_status "ExamStatus";
  parent_kind "ExamKind";
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT status, kind INTO parent_status, parent_kind FROM "Exam" WHERE id = OLD."examId";
    -- The privileged rollback/test-wipe setting (same GUC as forbid_mutation(), 0002) may still delete.
    IF current_setting('app.allow_version_delete', true) = 'on' THEN
      RETURN OLD;
    END IF;
    IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
      RAISE EXCEPTION 'DELETE on ExamQuestion is not allowed: exam % is no longer a draft', OLD."examId";
    END IF;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    SELECT status INTO parent_status FROM "Exam" WHERE id = OLD."examId";
    IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
      RAISE EXCEPTION 'UPDATE on ExamQuestion is not allowed: exam % is no longer a draft', OLD."examId";
    END IF;
    RETURN NEW;
  END IF;
  SELECT status, kind INTO parent_status, parent_kind FROM "Exam" WHERE id = NEW."examId";
  IF parent_status <> 'DRAFT' AND parent_kind IN ('MODEL_TEST', 'TEACHER') THEN
    RAISE EXCEPTION 'INSERT on ExamQuestion is not allowed: exam % is no longer a draft', NEW."examId";
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS examquestion_guard ON "ExamQuestion";
CREATE TRIGGER examquestion_guard BEFORE INSERT OR UPDATE OR DELETE ON "ExamQuestion"
  FOR EACH ROW EXECUTE FUNCTION examquestion_guard();
