import type { Prisma, PrismaClient } from '@hsc/db';
import {
  REVIEW_PAGE_MAX,
  resultResponseSchema,
  reviewPageSchema,
  type ResultResponseDTO,
  type ReviewPageDTO,
} from '@/dto/exam/result';
import { authorize, type AuthUser } from '../auth/authorize';
import { loadExamSettings } from './settings';

// Result and review (PRD G.9 #9, G.11, E.2, STU-07, STU-08). The only reader of answer keys and explanations for exams:
// it refuses while the attempt is IN_PROGRESS and, for model tests with `resultReleaseAt`, before that time.

type Db = PrismaClient | Prisma.TransactionClient;

type Fail<C extends string, S extends number> = { status: S; code: C };
type Common =
  | Fail<'LOGIN_REQUIRED', 401>
  | Fail<'FORBIDDEN', 403>
  | Fail<'NOT_FOUND', 404>
  | Fail<'NOT_FINISHED', 409>;

export type ResultOutcome = { status: 200; body: ResultResponseDTO } | Common;
export type ReviewOutcome =
  { status: 200; body: ReviewPageDTO } | Common | Fail<'WAITING' | 'NO_REVIEW', 409>;

const iso = (d: Date) => d.toISOString();

const head = {
  id: true,
  userId: true,
  status: true,
  startedAt: true,
  submittedAt: true,
  deadlineAt: true,
  finalizedAt: true,
  lateSyncApplied: true,
  scoreTotal: true,
  correctCount: true,
  wrongCount: true,
  unansweredCount: true,
  exam: { select: { title: true, kind: true, ranked: true, resultReleaseAt: true } },
} as const satisfies Prisma.ExamAttemptSelect;

type Head = Prisma.ExamAttemptGetPayload<{ select: typeof head }>;

async function ownedFinished(
  db: Db,
  user: AuthUser | null,
  attemptId: string,
): Promise<{ ok: true; a: Head } | { ok: false; fail: Common }> {
  if (!user) return { ok: false, fail: { status: 401, code: 'LOGIN_REQUIRED' } };
  const a = await db.examAttempt.findUnique({ where: { id: attemptId }, select: head });
  if (!a) return { ok: false, fail: { status: 404, code: 'NOT_FOUND' } };
  if (!authorize(user, 'exam.attempt', { ownerId: a.userId }).ok)
    return { ok: false, fail: { status: 403, code: 'FORBIDDEN' } };
  if (a.status === 'IN_PROGRESS') return { ok: false, fail: { status: 409, code: 'NOT_FINISHED' } };
  return { ok: true, a };
}

export async function loadResult(
  db: Db,
  user: AuthUser | null,
  attemptId: string,
  now: Date = new Date(),
): Promise<ResultOutcome> {
  const r = await ownedFinished(db, user, attemptId);
  if (!r.ok) return r.fail;
  const a = r.a;
  if (a.exam.resultReleaseAt && a.exam.resultReleaseAt > now) {
    return {
      status: 200,
      body: resultResponseSchema.parse({
        state: 'WAITING',
        attemptId: a.id,
        examTitle: a.exam.title,
        releaseAt: iso(a.exam.resultReleaseAt),
      }),
    };
  }
  const items = await db.attemptItem.findMany({
    where: { attemptId },
    select: {
      marks: true,
      negativeMarks: true,
      answer: { select: { isCorrect: true } },
      question: {
        select: {
          mappings: {
            where: { isPrimary: true },
            select: { chapter: { select: { id: true, chapterNo: true, nameBn: true } } },
            take: 1,
          },
        },
      },
    },
  });
  const settings = await loadExamSettings(db);
  let maxScore = 0;
  let negativeTotal = 0;
  const byChapter = new Map<
    string,
    { chapterId: string; chapterNo: number; nameBn: string; total: number; correct: number }
  >();
  for (const it of items) {
    maxScore += Number(it.marks);
    if (it.answer?.isCorrect === false) negativeTotal += Number(it.negativeMarks);
    const ch = it.question.mappings[0]?.chapter;
    if (!ch) continue;
    const row = byChapter.get(ch.id) ?? {
      chapterId: ch.id,
      chapterNo: ch.chapterNo,
      nameBn: ch.nameBn,
      total: 0,
      correct: 0,
    };
    row.total++;
    if (it.answer?.isCorrect === true) row.correct++;
    byChapter.set(ch.id, row);
  }
  const submittedAt = a.submittedAt ?? a.deadlineAt;
  const mayUpdate =
    !a.exam.ranked &&
    a.finalizedAt === null &&
    (a.status === 'AUTO_SUBMITTED' || a.status === 'EXPIRED_EMPTY') &&
    now.getTime() <= a.deadlineAt.getTime() + settings.unrankedLateSyncSeconds * 1000;
  return {
    status: 200,
    body: resultResponseSchema.parse({
      state: 'READY',
      attemptId: a.id,
      examTitle: a.exam.title,
      examKind: a.exam.kind,
      status: a.status,
      lateSyncApplied: a.lateSyncApplied,
      scoreTotal: Number(a.scoreTotal ?? 0),
      maxScore,
      correctCount: a.correctCount ?? 0,
      wrongCount: a.wrongCount ?? 0,
      unansweredCount: a.unansweredCount ?? 0,
      negativeTotal,
      secondsUsed: Math.max(0, Math.round((submittedAt.getTime() - a.startedAt.getTime()) / 1000)),
      submittedAt: iso(submittedAt),
      mayUpdate,
      chapters: [...byChapter.values()].sort((x, y) => x.chapterNo - y.chapterNo),
    }),
  };
}

export async function loadReview(
  db: Db,
  user: AuthUser | null,
  attemptId: string,
  page: { after: number; limit: number },
  now: Date = new Date(),
): Promise<ReviewOutcome> {
  const r = await ownedFinished(db, user, attemptId);
  if (!r.ok) return r.fail;
  const a = r.a;
  // G.9 #9: answers and explanations only for a submitted attempt, and for a model test only after its release time.
  if (a.exam.resultReleaseAt && a.exam.resultReleaseAt > now)
    return { status: 409, code: 'WAITING' };
  if (a.status !== 'SUBMITTED' && a.status !== 'AUTO_SUBMITTED')
    return { status: 409, code: 'NO_REVIEW' };

  const limit = Math.min(page.limit, REVIEW_PAGE_MAX);
  const rows = await db.attemptItem.findMany({
    where: { attemptId, position: { gt: page.after } },
    orderBy: { position: 'asc' },
    take: limit + 1,
    select: {
      id: true,
      position: true,
      marks: true,
      optionOrder: true,
      questionId: true,
      question: { select: { publicCode: true, examOnly: true } },
      answer: { select: { selectedOptionId: true, isCorrect: true, awardedMarks: true } },
      correctionNotices: {
        select: { newVersionId: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      questionVersion: {
        select: {
          language: true,
          stemHtml: true,
          mcqFormat: true,
          stimulusGroup: { select: { id: true, titleBn: true, bodyHtml: true } },
          answerKey: { select: { correctOptionId: true } },
          explanation: {
            select: { tier: true, conceptHtml: true, reasoningHtml: true, misconceptionHtml: true },
          },
          options: {
            select: {
              id: true,
              position: true,
              bodyHtml: true,
              explanation: { select: { noteHtml: true } },
            },
          },
        },
      },
    },
  });
  const more = rows.length > limit;
  const pageRows = rows.slice(0, limit);

  // Correction notices point at the corrected version: fetch each one's key option (position and text) once.
  const newIds = [
    ...new Set(pageRows.flatMap((x) => x.correctionNotices.map((n) => n.newVersionId))),
  ];
  const newVersions = newIds.length
    ? await db.questionVersion.findMany({
        where: { id: { in: newIds } },
        select: {
          id: true,
          versionNo: true,
          answerKey: { select: { correctOption: { select: { position: true, bodyHtml: true } } } },
        },
      })
    : [];
  const newById = new Map(newVersions.map((v) => [v.id, v]));

  const items = pageRows.flatMap((it) => {
    const v = it.questionVersion;
    const byId = new Map(v.options.map((o) => [o.id, o]));
    const displayed = it.optionOrder.flatMap((id) => {
      const o = byId.get(id);
      return o ? [o] : [];
    });
    const keyId = v.answerKey?.correctOptionId;
    const correctIdx = displayed.findIndex((o) => o.id === keyId);
    if (correctIdx < 0) return [];
    const selectedIdx = displayed.findIndex((o) => o.id === it.answer?.selectedOptionId);
    const notice = it.correctionNotices[0];
    const nv = notice ? newById.get(notice.newVersionId) : undefined;
    const nk = nv?.answerKey?.correctOption;
    const sameText = nk ? displayed.findIndex((o) => o.bodyHtml === nk.bodyHtml) : -1;
    return [
      {
        itemId: it.id,
        position: it.position,
        publicCode: it.question.publicCode,
        examOnly: it.question.examOnly,
        language: v.language,
        stemHtml: v.stemHtml,
        mcqFormat: v.mcqFormat,
        stimulus: v.stimulusGroup,
        marks: Number(it.marks),
        awardedMarks: Number(it.answer?.awardedMarks ?? 0),
        isCorrect: it.answer?.selectedOptionId == null ? null : (it.answer.isCorrect ?? null),
        selectedIndex: selectedIdx >= 0 ? selectedIdx + 1 : null,
        correctIndex: correctIdx + 1,
        options: displayed.map((o) => ({
          bodyHtml: o.bodyHtml,
          noteHtml: o.explanation?.noteHtml ?? null,
        })),
        explanation: v.explanation
          ? {
              tier: v.explanation.tier,
              conceptHtml: v.explanation.conceptHtml,
              reasoningHtml: v.explanation.reasoningHtml,
              misconceptionHtml: v.explanation.misconceptionHtml,
            }
          : null,
        correction:
          nv && nk
            ? {
                correctedIndex: sameText >= 0 ? sameText + 1 : null,
                correctedPosition: nk.position,
                newVersionNo: nv.versionNo,
              }
            : null,
      },
    ];
  });

  const last = pageRows[pageRows.length - 1];
  return {
    status: 200,
    body: reviewPageSchema.parse({
      attemptId: a.id,
      examTitle: a.exam.title,
      total: await db.attemptItem.count({ where: { attemptId } }),
      wrongCount: a.wrongCount ?? 0,
      unansweredCount: a.unansweredCount ?? 0,
      items,
      nextAfter: more && last ? last.position : null,
    }),
  };
}
