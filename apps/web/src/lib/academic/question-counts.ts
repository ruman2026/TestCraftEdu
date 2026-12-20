import type { PrismaClient } from '@hsc/db';
import type { AcademicNodeDTO, NodeKind } from '@/dto/admin/academic';
import type { Tx } from './nodes';

// Question and exam-source counts for the academic admin screens (P1-S3 placeholders, wired in P1-S5).
// "Questions" are distinct, non-archived questions: a question mapped to two chapters of one paper counts once
// for that paper. Teacher-private questions are not part of the platform syllabus counts.

type Db = PrismaClient | Tx;

/** Distinct live questions mapped to the node (or anything below it). Exam bodies/sources are separate. */
export async function questionCountForNode(db: Db, kind: NodeKind, id: string): Promise<number> {
  let rows: { n: bigint }[];
  switch (kind) {
    case 'topic':
      rows = await db.$queryRaw`
        SELECT count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        WHERE m."topicId" = ${id}::uuid AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL`;
      break;
    case 'chapter':
      rows = await db.$queryRaw`
        SELECT count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        WHERE m."chapterId" = ${id}::uuid AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL`;
      break;
    case 'paper':
      rows = await db.$queryRaw`
        SELECT count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        JOIN "Chapter" c ON c.id = m."chapterId"
        WHERE c."paperId" = ${id}::uuid AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL`;
      break;
    case 'subject':
      rows = await db.$queryRaw`
        SELECT count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        JOIN "Chapter" c ON c.id = m."chapterId" JOIN "Paper" p ON p.id = c."paperId"
        WHERE p."subjectId" = ${id}::uuid AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL`;
      break;
    case 'curriculum':
      rows = await db.$queryRaw`
        SELECT count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        JOIN "Chapter" c ON c.id = m."chapterId" JOIN "Paper" p ON p.id = c."paperId"
        JOIN "Subject" s ON s.id = p."subjectId"
        WHERE s."curriculumVersionId" = ${id}::uuid AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL`;
      break;
    case 'level':
      rows = await db.$queryRaw`
        SELECT count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        JOIN "Chapter" c ON c.id = m."chapterId" JOIN "Paper" p ON p.id = c."paperId"
        JOIN "Subject" s ON s.id = p."subjectId" JOIN "CurriculumVersion" cv ON cv.id = s."curriculumVersionId"
        WHERE cv."levelId" = ${id}::uuid AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL`;
      break;
  }
  return Number(rows[0]?.n ?? 0);
}

/** ACTIVE exam sources that use the node. Sources attach to level, curriculum, subject and paper only. */
export async function sourceCountForNode(db: Db, kind: NodeKind, id: string): Promise<number> {
  switch (kind) {
    case 'level':
      return db.examSource.count({ where: { levelId: id, status: 'ACTIVE' } });
    case 'curriculum':
      return db.examSource.count({ where: { curriculumVersionId: id, status: 'ACTIVE' } });
    case 'subject':
      return db.examSource.count({ where: { subjectId: id, status: 'ACTIVE' } });
    case 'paper':
      return db.examSource.count({ where: { paperId: id, status: 'ACTIVE' } });
    case 'chapter':
    case 'topic':
      return 0;
  }
}

/** Exam-body impact: its ACTIVE sources, and the distinct live questions printed in them. */
export async function examBodyCounts(
  db: Db,
  examBodyId: string,
): Promise<{ sourceCount: number; questionCount: number }> {
  const [sourceCount, rows] = await Promise.all([
    db.examSource.count({ where: { examBodyId, status: 'ACTIVE' } }),
    db.$queryRaw<{ n: bigint }[]>`
      SELECT count(DISTINCT a."questionId") AS n
      FROM "QuestionAppearance" a JOIN "ExamSource" s ON s.id = a."examSourceId"
      JOIN "Question" q ON q.id = a."questionId"
      WHERE s."examBodyId" = ${examBodyId}::uuid AND s."status" = 'ACTIVE'
        AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL`,
  ]);
  return { sourceCount, questionCount: Number(rows[0]?.n ?? 0) };
}

/** Per-node question counts for the whole tree: six small grouped queries, bounded by the tree size. */
export async function loadTreeQuestionCounts(db: Db): Promise<Map<string, number>> {
  const parts = await Promise.all([
    db.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT m."topicId"::text AS id, count(DISTINCT m."questionId") AS n
      FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
      WHERE m."topicId" IS NOT NULL AND q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL GROUP BY 1`,
    db.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT m."chapterId"::text AS id, count(DISTINCT m."questionId") AS n
      FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
      WHERE q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL GROUP BY 1`,
    db.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT c."paperId"::text AS id, count(DISTINCT m."questionId") AS n
      FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
      JOIN "Chapter" c ON c.id = m."chapterId"
      WHERE q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL GROUP BY 1`,
    db.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT p."subjectId"::text AS id, count(DISTINCT m."questionId") AS n
      FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
      JOIN "Chapter" c ON c.id = m."chapterId" JOIN "Paper" p ON p.id = c."paperId"
      WHERE q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL GROUP BY 1`,
    db.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT s."curriculumVersionId"::text AS id, count(DISTINCT m."questionId") AS n
      FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
      JOIN "Chapter" c ON c.id = m."chapterId" JOIN "Paper" p ON p.id = c."paperId"
      JOIN "Subject" s ON s.id = p."subjectId"
      WHERE q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL GROUP BY 1`,
    db.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT cv."levelId"::text AS id, count(DISTINCT m."questionId") AS n
      FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
      JOIN "Chapter" c ON c.id = m."chapterId" JOIN "Paper" p ON p.id = c."paperId"
      JOIN "Subject" s ON s.id = p."subjectId" JOIN "CurriculumVersion" cv ON cv.id = s."curriculumVersionId"
      WHERE q."status" <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL GROUP BY 1`,
  ]);
  const out = new Map<string, number>();
  for (const rows of parts) for (const r of rows) out.set(r.id, Number(r.n));
  return out;
}

export function applyQuestionCounts(nodes: AcademicNodeDTO[], counts: Map<string, number>): void {
  for (const n of nodes) {
    n.questionCount = counts.get(n.id) ?? 0;
    applyQuestionCounts(n.children, counts);
  }
}
