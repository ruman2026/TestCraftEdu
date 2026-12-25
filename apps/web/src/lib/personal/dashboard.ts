import type { PrismaClient } from '@hsc/db';
import {
  ME_EXAMS_MAX,
  ME_WEAK_MAX,
  WEAK_ACCURACY_BELOW,
  WEAK_MIN_ANSWERS,
  meSchema,
  progressSchema,
  type MeDTO,
  type ProgressDTO,
} from '@/dto/student/dashboard';
import { SINGLE_PAPER_SLUG } from '@/dto/public/questions';
import { practiceHref } from '@/dto/student/practice-session';
import { authorize, type AuthUser } from '../auth/authorize';
import { latestPinnedNotice } from '../notices/notices';
import { getEffectivePlanCached } from '../plans/effective';
import { activitySince, goalAndStreak } from './home';
import { STREAK_WINDOW_DAYS, dhakaKey } from './streak';

// STU-09 `/me` and STU-10 `/me/progress/[subject]` (PRD C.10). Deterministic, server-computed, per student. Standard
// metrics only (no ANALYTICS_ADVANCED). A question counts toward a chapter once, through its primary mapping, and only
// while it is public: published, not a sample, not `examOnly`, not a teacher's own (the PUBLIC_QUESTION_WHERE rule).

type Fail = { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };
export type DashboardOutcome<T> =
  { status: 200; body: T } | Fail | { status: 404; code: 'NOT_FOUND' };

function denied(user: AuthUser | null): Fail | null {
  const d = authorize(user, 'practice.use');
  if (d.ok && user) return null;
  return d.ok || d.reason === 'unauthenticated'
    ? { status: 401, code: 'LOGIN_REQUIRED' }
    : { status: 403, code: 'FORBIDDEN' };
}

export interface ChapterStat {
  chapterId: string;
  /** Public questions whose primary mapping is this chapter. */
  total: number;
  /** Of those, answered at least once by this student. */
  answered: number;
  /** Total answers given (sum of per-question attempts) and how many were correct. */
  answers: number;
  correct: number;
}

/** C.10: weak = accuracy below 60% with at least 10 answers. Integer maths, so 59.6% is weak and never shows as "60". */
export function isWeak(answers: number, correct: number): boolean {
  return answers >= WEAK_MIN_ANSWERS && correct * 100 < WEAK_ACCURACY_BELOW * answers;
}
export const accuracyPct = (answers: number, correct: number): number | null =>
  answers > 0 ? Math.floor((correct * 100) / answers) : null;
export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? Math.min(100, Math.floor((part * 100) / whole)) : 0;

/** One grouped read over the public bank joined with this student's state. Bounded by the number of chapters. */
export async function loadChapterStats(
  prisma: PrismaClient,
  userId: string,
): Promise<ChapterStat[]> {
  const rows = await prisma.$queryRaw<
    Array<{ chapterId: string; total: number; answered: number; answers: number; correct: number }>
  >`
    WITH pm AS (
      SELECT DISTINCT ON (m."questionId") m."questionId", m."chapterId"
      FROM "QuestionAcademicMapping" m
      JOIN "Question" q ON q."id" = m."questionId"
      WHERE q."status" = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
        AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
      ORDER BY m."questionId", m."isPrimary" DESC, m."createdAt" ASC
    )
    SELECT pm."chapterId" AS "chapterId",
           count(*)::int AS "total",
           (count(s."questionId") FILTER (WHERE s."lastAnsweredAt" IS NOT NULL))::int AS "answered",
           coalesce(sum(s."attempts"), 0)::int AS "answers",
           coalesce(sum(s."correctCount"), 0)::int AS "correct"
    FROM pm
    LEFT JOIN "UserQuestionState" s ON s."questionId" = pm."questionId" AND s."userId" = ${userId}::uuid
    GROUP BY pm."chapterId"`;
  return rows;
}

const ACTIVE_TREE = {
  status: 'ACTIVE',
  paper: { status: 'ACTIVE', subject: { status: 'ACTIVE' } },
} as const;

const chapterHref = (
  subjectSlug: string,
  paper: { slug: string; paperNo: number },
  chapterSlug: string,
) =>
  practiceHref({
    source: 'chapter',
    subject: subjectSlug,
    paper: paper.paperNo === 0 ? SINGLE_PAPER_SLUG : paper.slug,
    chapter: chapterSlug,
  });

export async function loadMe(
  prisma: PrismaClient,
  user: AuthUser | null,
  now: Date = new Date(),
): Promise<DashboardOutcome<MeDTO>> {
  const f = denied(user);
  if (f || !user) return f ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const today = dhakaKey(now);
  const [me, days, stats, chapters, attempts, notice, plan] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { displayName: true, hscYear: true, dailyGoal: true },
    }),
    prisma.dailyActivity.findMany({
      where: { userId: user.id, day: { gte: activitySince(today) } },
      select: { day: true, answered: true, goalMet: true },
      orderBy: { day: 'desc' },
      take: STREAK_WINDOW_DAYS + 2,
    }),
    loadChapterStats(prisma, user.id),
    prisma.chapter.findMany({
      where: ACTIVE_TREE,
      select: {
        id: true,
        slug: true,
        nameBn: true,
        sortOrder: true,
        paper: {
          select: {
            slug: true,
            paperNo: true,
            nameBn: true,
            sortOrder: true,
            subject: { select: { id: true, slug: true, nameBn: true, sortOrder: true } },
          },
        },
      },
    }),
    prisma.examAttempt.findMany({
      where: { userId: user.id, status: { not: 'IN_PROGRESS' } },
      orderBy: { startedAt: 'desc' },
      take: ME_EXAMS_MAX,
      select: {
        id: true,
        status: true,
        scoreTotal: true,
        submittedAt: true,
        exam: { select: { title: true, resultReleaseAt: true } },
      },
    }),
    latestPinnedNotice(prisma, user, now),
    getEffectivePlanCached(prisma, user.id, now), // display only (PRD I.6)
  ]);
  if (!me) return { status: 404, code: 'NOT_FOUND' };

  const sums = attempts.length
    ? await prisma.attemptItem.groupBy({
        by: ['attemptId'],
        where: { attemptId: { in: attempts.map((a) => a.id) } },
        _sum: { marks: true },
      })
    : [];
  const maxOf = new Map(sums.map((s) => [s.attemptId, Number(s._sum.marks ?? 0)]));

  const statOf = new Map(stats.map((s) => [s.chapterId, s]));
  const bySubject = new Map<
    string,
    { slug: string; nameBn: string; sort: number; total: number; answered: number }
  >();
  const weak: Array<{ accuracy: number; answers: number; item: MeDTO['weak'][number] }> = [];
  for (const ch of chapters) {
    const st = statOf.get(ch.id);
    if (!st) continue;
    const sub = ch.paper.subject;
    const agg = bySubject.get(sub.id) ?? {
      slug: sub.slug,
      nameBn: sub.nameBn,
      sort: sub.sortOrder,
      total: 0,
      answered: 0,
    };
    agg.total += st.total;
    agg.answered += st.answered;
    bySubject.set(sub.id, agg);
    if (isWeak(st.answers, st.correct)) {
      const accuracy = accuracyPct(st.answers, st.correct) ?? 0;
      weak.push({
        accuracy,
        answers: st.answers,
        item: {
          subject: { slug: sub.slug, nameBn: sub.nameBn },
          paperNameBn: ch.paper.nameBn,
          chapterNameBn: ch.nameBn,
          accuracy,
          answers: st.answers,
          href: chapterHref(sub.slug, ch.paper, ch.slug),
        },
      });
    }
  }
  // Weakest first (lowest accuracy; more answers breaks a tie), so the primary CTA points at the weakest chapter.
  weak.sort((a, b) => a.accuracy - b.accuracy || b.answers - a.answers);

  const g = goalAndStreak(me.dailyGoal, days, today);
  return {
    status: 200,
    body: meSchema.parse({
      profile: { displayName: me.displayName, hscYear: me.hscYear },
      plan: {
        code: plan.code,
        nameBn: plan.nameBn,
        nameEn: plan.nameEn,
        isFree: plan.isFree,
        endsAt: plan.endsAt?.toISOString() ?? null,
      },
      goal: { answered: g.answered, goal: g.goal, met: g.met },
      streak: { days: g.streak.days, freezeAvailable: g.streak.freezeAvailable },
      subjects: [...bySubject.values()]
        .filter((s) => s.total > 0)
        .sort((a, b) => a.sort - b.sort || a.slug.localeCompare(b.slug))
        .map((s) => ({
          slug: s.slug,
          nameBn: s.nameBn,
          total: s.total,
          answered: s.answered,
          percent: percentOf(s.answered, s.total),
        })),
      weak: weak.slice(0, ME_WEAK_MAX).map((w) => w.item),
      exams: attempts.map((a) => {
        // Before `resultReleaseAt` no score leaves the server (G.9 #9).
        const hold = a.exam.resultReleaseAt !== null && a.exam.resultReleaseAt > now;
        return {
          attemptId: a.id,
          title: a.exam.title,
          status: a.status === 'IN_PROGRESS' ? 'EXPIRED_EMPTY' : a.status,
          scoreTotal: hold || a.scoreTotal === null ? null : Number(a.scoreTotal),
          maxScore: hold ? 0 : (maxOf.get(a.id) ?? 0),
          at: a.submittedAt?.toISOString() ?? null,
        };
      }),
      notice,
    }),
  };
}

export async function loadSubjectProgress(
  prisma: PrismaClient,
  user: AuthUser | null,
  subjectSlug: string,
): Promise<DashboardOutcome<ProgressDTO>> {
  const f = denied(user);
  if (f || !user) return f ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const subject = await prisma.subject.findFirst({
    where: { slug: subjectSlug, status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
    select: {
      slug: true,
      nameBn: true,
      papers: {
        where: { status: 'ACTIVE' },
        orderBy: [{ sortOrder: 'asc' }, { paperNo: 'asc' }],
        select: {
          slug: true,
          paperNo: true,
          nameBn: true,
          chapters: {
            where: { status: 'ACTIVE' },
            orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
            select: { id: true, slug: true, nameBn: true },
          },
        },
      },
    },
  });
  if (!subject) return { status: 404, code: 'NOT_FOUND' };
  const statOf = new Map((await loadChapterStats(prisma, user.id)).map((s) => [s.chapterId, s]));
  let answeredTotal = 0;
  const papers = subject.papers.map((p) => ({
    slug: p.slug,
    nameBn: p.nameBn,
    chapters: p.chapters.map((ch) => {
      const st = statOf.get(ch.id);
      const total = st?.total ?? 0;
      const answered = st?.answered ?? 0;
      answeredTotal += answered;
      return {
        slug: ch.slug,
        nameBn: ch.nameBn,
        total,
        answered,
        percent: percentOf(answered, total),
        answers: st?.answers ?? 0,
        accuracy: st ? accuracyPct(st.answers, st.correct) : null,
        weak: st ? isWeak(st.answers, st.correct) : false,
        href: chapterHref(subject.slug, p, ch.slug),
      };
    }),
  }));
  return {
    status: 200,
    body: progressSchema.parse({
      subject: { slug: subject.slug, nameBn: subject.nameBn },
      papers,
      answeredTotal,
    }),
  };
}
