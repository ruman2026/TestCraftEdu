import type { Prisma, PrismaClient } from '@hsc/db';
import { percent, practiceHubSchema, type PracticeHubDTO } from '@/dto/student/practice-hub';
import { authorize, type AuthUser } from '../auth/authorize';
import { listHscTree } from '../public-browse';

// STU-01 `/practice` data (PRD C.2, B.2 P2-S2). Authorizes first (signed-in: practice.use; guest: content.browse),
// then reads the HSC tree with published counts. A signed-in student also gets "তোমার n%": the share of a chapter's
// currently public questions they have answered at least once in practice. `null` = not allowed.

type Db = PrismaClient | Prisma.TransactionClient;

interface DoneRow {
  id: string;
  n: bigint | number;
}

/** Distinct public questions the user has answered, per chapter and per subject. */
async function practisedCounts(db: Db, userId: string, chapterIds: string[], subjectIds: string[]) {
  if (chapterIds.length === 0)
    return { chapters: new Map<string, number>(), subjects: new Map<string, number>() };
  const [chapters, subjects] = await Promise.all([
    db.$queryRaw<DoneRow[]>`
      SELECT m."chapterId"::text AS id, count(DISTINCT s."questionId") AS n
      FROM "UserQuestionState" s
      JOIN "Question" q ON q.id = s."questionId"
      JOIN "QuestionAcademicMapping" m ON m."questionId" = s."questionId"
      WHERE s."userId" = ${userId}::uuid AND s."attempts" > 0
        AND m."chapterId" = ANY(${chapterIds}::uuid[])
        AND q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
        AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
      GROUP BY 1`,
    db.$queryRaw<DoneRow[]>`
      SELECT p."subjectId"::text AS id, count(DISTINCT s."questionId") AS n
      FROM "UserQuestionState" s
      JOIN "Question" q ON q.id = s."questionId"
      JOIN "QuestionAcademicMapping" m ON m."questionId" = s."questionId"
      JOIN "Chapter" c ON c.id = m."chapterId" AND c.status = 'ACTIVE'
      JOIN "Paper" p ON p.id = c."paperId" AND p.status = 'ACTIVE'
      WHERE s."userId" = ${userId}::uuid AND s."attempts" > 0
        AND p."subjectId" = ANY(${subjectIds}::uuid[])
        AND q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
        AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
      GROUP BY 1`,
  ]);
  const toMap = (rows: DoneRow[]) => new Map(rows.map((r) => [r.id, Number(r.n)]));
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
    ? await practisedCounts(
        db,
        user.id,
        tree.flatMap((s) => s.papers.flatMap((p) => p.chapters.map((c) => c.id))),
        tree.map((s) => s.id),
      )
    : null;
  const pct = (map: Map<string, number> | undefined, id: string, total: number) =>
    map ? percent(map.get(id) ?? 0, total) : null;

  return practiceHubSchema.parse({
    signedIn: user !== null,
    subjects: tree.map((s) => ({
      slug: s.slug,
      nameBn: s.nameBn,
      questionCount: s.questionCount,
      completion: pct(done?.subjects, s.id, s.questionCount),
      papers: s.papers.map((p) => ({
        slug: p.slug,
        nameBn: p.nameBn,
        isSingle: p.isSingle,
        chapters: p.chapters.map((c) => ({
          slug: c.slug,
          chapterNo: c.chapterNo,
          nameBn: c.nameBn,
          questionCount: c.questionCount,
          completion: pct(done?.chapters, c.id, c.questionCount),
        })),
      })),
    })),
  });
}
