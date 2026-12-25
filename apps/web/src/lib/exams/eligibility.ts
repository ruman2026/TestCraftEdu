import { Prisma } from '@hsc/db';
import { PUBLIC_Q_SQL } from '../personal/rows';

// Which questions may sit in an exam (PRD D.3.1, D.3.6, G.1). One predicate, two scopes:
//   - student exams (custom, board paper): publicly visible MCQs only, so `examOnly` never enters;
//   - platform Model Tests (P2-S6b): the same, except `examOnly` is allowed (and is the reason it exists).
// Both need an answer key and at least two options, or the question could not be scored or shown.

const HAS_KEY = Prisma.sql`EXISTS (SELECT 1 FROM "McqAnswerKey" k WHERE k."questionVersionId" = q."currentVersionId")`;
const HAS_OPTIONS = Prisma.sql`(SELECT count(*) FROM "McqOption" o WHERE o."questionVersionId" = q."currentVersionId") >= 2`;

/** SQL over a `Question q` alias: student-exam eligible (never `examOnly`). */
export const STUDENT_EXAM_ELIGIBLE_SQL = Prisma.sql`q.type = 'MCQ' AND ${PUBLIC_Q_SQL} AND ${HAS_KEY}`;

/** SQL over a `Question q` alias: eligible for a platform Model Test (`examOnly` allowed, never a teacher-private one). */
export const MODEL_TEST_ELIGIBLE_SQL = Prisma.sql`q.type = 'MCQ' AND q.status = 'PUBLISHED' AND q."isSample" = false
  AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL AND ${HAS_KEY} AND ${HAS_OPTIONS}`;

export { HAS_KEY };
