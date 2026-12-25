import { Prisma, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import { getDict } from '@/i18n';
import { authorize, type AuthUser } from '../auth/authorize';
import { PUBLIC_Q_SQL } from '../personal/rows';
import { resolveBoardSource, resolveHscScope, sectionFromSlug } from '../public-browse';
import { newSeed } from '../practice/order';
import { selectForExam, type Candidate } from './select';

// Creating a student's own exam (PRD C.9, D.6, G.1, G.10). A custom or board-paper exam is private to the student who
// asked for it, unranked, and pins each question's CURRENT version when it is created. Only publicly visible MCQs are
// eligible (examOnly, drafts, samples and teacher-private questions never enter, PRD D.3.1); a question needs an
// answer key or it could not be scored.

type Db = PrismaClient | Prisma.TransactionClient;

const slug = z.string().regex(/^[a-z0-9-]{1,64}$/);
const year = z.coerce.number().int().min(1950).max(2100);

export const EXAM_COUNT_MIN = 10;
export const EXAM_COUNT_MAX = 100;
/** The negative-mark choices of STU-04. HSC board MCQs have none; admission tests often use 0.25 [LD-PENDING Q6]. */
export const NEGATIVE_MARK_CHOICES = [0, 0.25, 0.5] as const;

export const customExamInput = z
  .object({
    subject: slug,
    paper: slug,
    chapters: z.array(slug).min(1).max(30),
    topic: slug.optional(),
    count: z.number().int().min(EXAM_COUNT_MIN).max(EXAM_COUNT_MAX),
    durationMinutes: z.number().int().min(5).max(240),
    negativeMarks: z.union([z.literal(0), z.literal(0.25), z.literal(0.5)]).default(0),
  })
  .strict()
  .refine((v) => v.topic === undefined || v.chapters.length === 1, {
    message: 'topic needs exactly one chapter',
  })
  .refine((v) => new Set(v.chapters).size === v.chapters.length, { message: 'duplicate chapter' });
export type CustomExamInput = z.infer<typeof customExamInput>;

export const boardExamInput = z
  .object({
    body: slug,
    year,
    subject: slug,
    paper: slug,
    section: z.enum(['mcq']),
    negativeMarks: z.union([z.literal(0), z.literal(0.25), z.literal(0.5)]).default(0),
  })
  .strict();
export type BoardExamInput = z.infer<typeof boardExamInput>;

export const previewInput = z
  .object({
    subject: slug,
    paper: slug,
    chapters: z.array(slug).min(1).max(30),
    topic: slug.optional(),
    count: z.number().int().min(EXAM_COUNT_MIN).max(EXAM_COUNT_MAX),
  })
  .strict();

/** Enough rows to fill a 100-question exam with whole passage blocks, without reading a whole subject. */
const POOL_ROWS = 1_000;

/** G.10: the pool may be a bit under the request when blocks do not pack; below this it is "too small". */
export type CreateExamOutcome =
  | { status: 201; body: { examId: string; questionCount: number; durationMinutes: number } }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 422; code: 'POOL_TOO_SMALL'; available: number };

export type PreviewOutcome =
  | {
      status: 200;
      body: { available: number; selected: number; overshoot: boolean; capped: boolean };
    }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' };

interface PoolRow {
  id: string;
  uk: string;
  so: number | null;
  fid: string | null;
  ex: boolean;
}

const HAS_KEY = Prisma.sql`EXISTS (SELECT 1 FROM "McqAnswerKey" k WHERE k."questionVersionId" = q."currentVersionId")`;

async function resolveChapters(
  db: Db,
  input: { subject: string; paper: string; chapters: string[]; topic?: string | undefined },
): Promise<{
  chapterIds: string[];
  topicId: string | null;
  subjectNameBn: string;
  paperNameBn: string;
} | null> {
  const ids: string[] = [];
  let topicId: string | null = null;
  let subjectNameBn = '';
  let paperNameBn = '';
  for (const c of input.chapters) {
    const r = await resolveHscScope(db, {
      subjectSlug: input.subject,
      paperSlug: input.paper,
      chapterSlug: c,
      ...(input.topic !== undefined ? { topicSlug: input.topic } : {}),
    });
    if (!r) return null;
    ids.push(r.chapterId);
    topicId = r.topicId;
    subjectNameBn = r.subject.nameBn;
    paperNameBn = r.paper.nameBn;
  }
  return { chapterIds: ids, topicId, subjectNameBn, paperNameBn };
}

/** Random-ordered candidates (blocks contiguous); a passage is pooled whole even if only some members are mapped. */
async function customPool(
  db: Db,
  chapterIds: string[],
  topicId: string | null,
  seed: string,
): Promise<{ rows: PoolRow[]; capped: boolean }> {
  const rows = await db.$queryRaw<PoolRow[]>`
    WITH mine AS (
      SELECT DISTINCT q.id, q."stimulusGroupId" AS gid
      FROM "QuestionAcademicMapping" m
      JOIN "Question" q ON q.id = m."questionId"
      WHERE m."chapterId" = ANY(${chapterIds}::uuid[])
        AND (${topicId}::uuid IS NULL OR m."topicId" = ${topicId}::uuid)
        AND q.type = 'MCQ' AND ${PUBLIC_Q_SQL}
    ),
    pool AS (
      SELECT q.id, q."stimulusGroupId" AS gid, q."stimulusOrder" AS so,
        fm."familyId" AS fid, coalesce(fm."variantType" = 'EXACT_REPEAT', false) AS ex
      FROM "Question" q
      LEFT JOIN "FamilyMember" fm ON fm."questionId" = q.id
      WHERE q.type = 'MCQ' AND ${PUBLIC_Q_SQL} AND ${HAS_KEY}
        AND (q.id IN (SELECT id FROM mine)
          OR (q."stimulusGroupId" IS NOT NULL
            AND q."stimulusGroupId" IN (SELECT gid FROM mine WHERE gid IS NOT NULL)))
    )
    SELECT id::text AS id, coalesce(gid, id)::text AS uk, so, fid::text AS fid, ex
    FROM pool
    ORDER BY md5(${seed} || coalesce(gid, id)::text), uk, so NULLS FIRST, id
    LIMIT ${POOL_ROWS + 1}`;
  return { rows: rows.slice(0, POOL_ROWS), capped: rows.length > POOL_ROWS };
}

const toCandidates = (rows: PoolRow[]): Candidate[] =>
  rows.map((r) => ({
    id: r.id,
    unitKey: r.uk,
    stimulusOrder: r.so,
    familyId: r.fid,
    exactRepeat: r.ex,
  }));

/** STU-04 summary line: how many questions this choice would give (no exam is created). */
export async function previewCustomExam(
  db: Db,
  user: AuthUser | null,
  input: z.infer<typeof previewInput>,
): Promise<PreviewOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (!authorize(user, 'practice.use').ok) return { status: 403, code: 'FORBIDDEN' };
  const scope = await resolveChapters(db, input);
  if (!scope) return { status: 404, code: 'NOT_FOUND' };
  const pool = await customPool(db, scope.chapterIds, scope.topicId, 'preview');
  const sel = selectForExam(toCandidates(pool.rows), input.count);
  return {
    status: 200,
    body: {
      available: pool.rows.length,
      selected: sel.ids.length,
      overshoot: sel.overshot,
      capped: pool.capped,
    },
  };
}

interface PinRow {
  id: string;
  currentVersionId: string | null;
}

/** ExamQuestion rows pinned to the questions' current versions, in the given order. */
async function pinQuestions(
  db: Db,
  ids: string[],
  marks: number,
  negative: number,
): Promise<Prisma.ExamQuestionCreateManyExamInput[]> {
  const rows = await db.question.findMany({
    where: { id: { in: ids }, type: 'MCQ' },
    select: { id: true, currentVersionId: true },
  });
  const byId = new Map<string, PinRow>(rows.map((r) => [r.id, r]));
  return ids.flatMap((id, i) => {
    const v = byId.get(id)?.currentVersionId;
    return v
      ? [{ position: i + 1, questionId: id, questionVersionId: v, marks, negativeMarks: negative }]
      : [];
  });
}

export async function createCustomExam(
  prisma: PrismaClient,
  user: AuthUser | null,
  input: CustomExamInput,
  now: Date = new Date(),
): Promise<CreateExamOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (!authorize(user, 'practice.use').ok) return { status: 403, code: 'FORBIDDEN' };
  const scope = await resolveChapters(prisma, input);
  if (!scope) return { status: 404, code: 'NOT_FOUND' };

  const pool = await customPool(prisma, scope.chapterIds, scope.topicId, newSeed());
  if (pool.rows.length < input.count) {
    return { status: 422, code: 'POOL_TOO_SMALL', available: pool.rows.length };
  }
  const sel = selectForExam(toCandidates(pool.rows), input.count);
  if (sel.ids.length === 0) return { status: 422, code: 'POOL_TOO_SMALL', available: 0 };

  const t = getDict('bn').student.exams;
  const exam = await prisma.$transaction(async (tx) => {
    const questions = await pinQuestions(tx, sel.ids, 1, input.negativeMarks);
    const created = await tx.exam.create({
      data: {
        kind: 'CUSTOM',
        ownerType: 'STUDENT',
        createdById: user.id,
        title: t.customTitle.replace('{subject}', scope.subjectNameBn),
        durationSeconds: input.durationMinutes * 60,
        marksPerCorrect: 1,
        negativeMarksPerWrong: input.negativeMarks,
        shuffleQuestions: true,
        shuffleOptions: true,
        ranked: false,
        status: 'PUBLISHED',
        createdAt: now,
        questions: { createMany: { data: questions } },
      },
      select: { id: true },
    });
    return { id: created.id, count: questions.length };
  });
  return {
    status: 201,
    body: {
      examId: exam.id,
      questionCount: exam.count,
      durationMinutes: input.durationMinutes,
    },
  };
}

/**
 * "পরীক্ষা হিসেবে দাও" on a board paper (PUB-06, PRD C.3, G.2): every public MCQ of the paper in printed order, options
 * in printed order, a passage block kept whole in `stimulusOrder`. Duration defaults to one minute per question
 * (min 10) [LD-PENDING: PRD says "standard duration from the ExamSource or admin default"; neither exists yet].
 */
export async function createBoardPaperExam(
  prisma: PrismaClient,
  user: AuthUser | null,
  input: BoardExamInput,
  now: Date = new Date(),
): Promise<CreateExamOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (!authorize(user, 'practice.use').ok) return { status: 403, code: 'FORBIDDEN' };
  const section = sectionFromSlug(input.section);
  if (!section) return { status: 404, code: 'NOT_FOUND' };
  const source = await resolveBoardSource(prisma, {
    bodySlug: input.body,
    year: input.year,
    subjectSlug: input.subject,
    paperSlug: input.paper,
    section,
  });
  if (!source) return { status: 404, code: 'NOT_FOUND' };

  const rows = await prisma.$queryRaw<{ id: string; gid: string | null; so: number | null }[]>`
    SELECT q.id::text AS id, q."stimulusGroupId"::text AS gid, q."stimulusOrder" AS so
    FROM "QuestionAppearance" a
    JOIN "Question" q ON q.id = a."questionId"
    WHERE a."examSourceId" = ${source.sourceId}::uuid
      AND q.type = 'MCQ' AND ${PUBLIC_Q_SQL} AND ${HAS_KEY}
    ORDER BY a."sortKey", q.id
    LIMIT ${EXAM_COUNT_MAX + 1}`;
  if (rows.length === 0) return { status: 422, code: 'POOL_TOO_SMALL', available: 0 };
  const ids = rows.slice(0, EXAM_COUNT_MAX).map((r) => r.id);
  const minutes = Math.max(10, ids.length);

  const t = getDict('bn').student.exams;
  const exam = await prisma.$transaction(async (tx) => {
    const questions = await pinQuestions(tx, ids, 1, input.negativeMarks);
    const created = await tx.exam.create({
      data: {
        kind: 'BOARD_PAPER',
        ownerType: 'STUDENT',
        createdById: user.id,
        title: t.boardTitle
          .replace('{body}', source.body.nameBn)
          .replace('{year}', String(input.year))
          .replace('{subject}', source.subject.nameBn),
        durationSeconds: minutes * 60,
        marksPerCorrect: 1,
        negativeMarksPerWrong: input.negativeMarks,
        // G.2: board-paper exams keep printed question and option order.
        shuffleQuestions: false,
        shuffleOptions: false,
        ranked: false,
        examSourceId: source.sourceId,
        status: 'PUBLISHED',
        createdAt: now,
        questions: { createMany: { data: questions } },
      },
      select: { id: true },
    });
    return { id: created.id, count: questions.length };
  });
  return {
    status: 201,
    body: { examId: exam.id, questionCount: exam.count, durationMinutes: minutes },
  };
}
