import type { Prisma, PrismaClient } from '@hsc/db';
import { percent, practiceHubSchema, type PracticeHubDTO } from '@/dto/student/practice-hub';
import { authorize, type AuthUser } from '../auth/authorize';
import { listHscTree } from '../public-browse';

// STU-01 `/practice` data (PRD C.2, B.2 P2-S2). Authorizes first (signed-in: practice.use; guest: content.browse),
// then reads the HSC tree with published counts. A signed-in student also gets "তোমার n%": the share of a chapter's
// currently public MCQs they have answered at least once in practice. `null` = not allowed.

type Db = PrismaClient | Prisma.TransactionClient;

interface DoneRow {
  id: string;
  done: bigint | number;
  total: bigint | number;
}

type Progress = Map<string, { done: number; total: number }>;

/**
 * Per chapter and per subject: public MCQs (the denominator; only MCQ checks record state, so a CQ never counts
 * against 100 %) and how many of them the user has answered at least once.
 */
async function progress(db: Db, userId: string, chapterIds: string[], subjectIds: string[]) {
  if (chapterIds.length === 0)
    return { chapters: new Map() as Progress, subjects: new Map() as Progress };
  const [chapters, subjects] = await Promise.all([
    db.$queryRaw<DoneRow[]>`
      SELECT m."chapterId"::text AS id, count(DISTINCT q.id) AS total,
        count(DISTINCT q.id) FILTER (WHERE s."attempts" > 0) AS done
      FROM "QuestionAcademicMapping" m
      JOIN "Question" q ON q.id = m."questionId"
      LEFT JOIN "UserQuestionState" s ON s."questionId" = q.id AND s."userId" = ${userId}::uuid
      WHERE m."chapterId" = ANY(${chapterIds}::uuid[]) AND q.type = 'MCQ'
        AND q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
        AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
      GROUP BY 1`,
    db.$queryRaw<DoneRow[]>`
      SELECT p."subjectId"::text AS id, count(DISTINCT q.id) AS total,
        count(DISTINCT q.id) FILTER (WHERE s."attempts" > 0) AS done
      FROM "QuestionAcademicMapping" m
      JOIN "Question" q ON q.id = m."questionId"
      JOIN "Chapter" c ON c.id = m."chapterId" AND c.status = 'ACTIVE'
      JOIN "Paper" p ON p.id = c."paperId" AND p.status = 'ACTIVE'
      LEFT JOIN "UserQuestionState" s ON s."questionId" = q.id AND s."userId" = ${userId}::uuid
      WHERE p."subjectId" = ANY(${subjectIds}::uuid[]) AND q.type = 'MCQ'
        AND q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
        AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
      GROUP BY 1`,
  ]);
  const toMap = (rows: DoneRow[]): Progress =>
    new Map(rows.map((r) => [r.id, { done: Number(r.done), total: Number(r.total) }]));
  return { chapters: toMap(chapters), subjects: toMap(subjects) };
}

export async function loadPracticeHub(
  db: Db,
  user: AuthUser | null,
): Promise<PracticeHubDTO | null> {
  const decision = user ? authorize(user, 'practice.use') : authorize(null, 'content.browse');
  if (!decision.ok) return null;

  const tree = await listHscTree(db);
  const done = user
    ? await progress(
        db,
        user.id,
        tree.flatMap((s) => s.papers.flatMap((p) => p.chapters.map((c) => c.id))),
        tree.map((s) => s.id),
      )
    : null;
  const pct = (map: Progress | undefined, id: string) => {
    if (!map) return null;
    const p = map.get(id);
    return p ? percent(p.done, p.total) : 0;
  };

  return practiceHubSchema.parse({
    signedIn: user !== null,
    subjects: tree.map((s) => ({
      slug: s.slug,
      nameBn: s.nameBn,
      questionCount: s.questionCount,
      completion: pct(done?.subjects, s.id),
      papers: s.papers.map((p) => ({
        slug: p.slug,
        nameBn: p.nameBn,
        isSingle: p.isSingle,
        chapters: p.chapters.map((c) => ({
          slug: c.slug,
          chapterNo: c.chapterNo,
          nameBn: c.nameBn,
          questionCount: c.questionCount,
          completion: pct(done?.chapters, c.id),
        })),
      })),
    })),
  });
}
