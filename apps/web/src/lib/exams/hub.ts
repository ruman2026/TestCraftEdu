import type { PrismaClient } from '@hsc/db';
import { HUB_MODEL_MAX, HUB_PAST_MAX, hubSchema, type HubDTO } from '@/dto/exam/hub';
import { authorize, type AuthUser } from '../auth/authorize';

export type HubOutcome =
  | { status: 200; body: HubDTO }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' };

/** STU-03: open attempts first, then the most recent finished ones (page size is the L.3 student maximum or less). */
export async function loadExamsHub(
  prisma: PrismaClient,
  user: AuthUser | null,
  now: Date = new Date(),
): Promise<HubOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (!authorize(user, 'practice.use').ok) return { status: 403, code: 'FORBIDDEN' };
  const [open, past, model] = await Promise.all([
    prisma.examAttempt.findMany({
      where: { userId: user.id, status: 'IN_PROGRESS' },
      orderBy: { deadlineAt: 'asc' },
      take: 20,
      select: {
        id: true,
        deadlineAt: true,
        exam: { select: { title: true, kind: true } },
      },
    }),
    prisma.examAttempt.findMany({
      where: { userId: user.id, status: { not: 'IN_PROGRESS' } },
      orderBy: { startedAt: 'desc' },
      take: HUB_PAST_MAX,
      select: {
        id: true,
        status: true,
        scoreTotal: true,
        submittedAt: true,
        exam: { select: { title: true, kind: true, resultReleaseAt: true } },
      },
    }),
    // Active and upcoming platform Model Tests: published, and not past their window.
    prisma.exam.findMany({
      where: {
        kind: 'MODEL_TEST',
        status: 'PUBLISHED',
        OR: [{ windowEndAt: null }, { windowEndAt: { gt: now } }],
      },
      orderBy: [{ windowStartAt: { sort: 'asc', nulls: 'first' } }, { id: 'desc' }],
      take: HUB_MODEL_MAX,
      select: {
        id: true,
        title: true,
        windowStartAt: true,
        windowEndAt: true,
        ranked: true,
        requiredFeature: true,
        durationSeconds: true,
        _count: { select: { questions: true } },
      },
    }),
  ]);
  const sums = past.length
    ? await prisma.attemptItem.groupBy({
        by: ['attemptId'],
        where: { attemptId: { in: past.map((p) => p.id) } },
        _sum: { marks: true },
      })
    : [];
  const maxOf = new Map(sums.map((s) => [s.attemptId, Number(s._sum.marks ?? 0)]));
  return {
    status: 200,
    body: hubSchema.parse({
      serverNow: now.toISOString(),
      open: open.map((a) => ({
        attemptId: a.id,
        examTitle: a.exam.title,
        examKind: a.exam.kind,
        deadlineAt: a.deadlineAt.toISOString(),
      })),
      past: past.map((a) => {
        // Before `resultReleaseAt` nothing about the outcome leaves the server: no score, no maximum (G.9 #9).
        const hold = a.exam.resultReleaseAt !== null && a.exam.resultReleaseAt > now;
        return {
          attemptId: a.id,
          examTitle: a.exam.title,
          examKind: a.exam.kind,
          status: a.status === 'IN_PROGRESS' ? 'EXPIRED_EMPTY' : a.status,
          scoreTotal: hold || a.scoreTotal === null ? null : Number(a.scoreTotal),
          maxScore: hold ? 0 : (maxOf.get(a.id) ?? 0),
          submittedAt: a.submittedAt?.toISOString() ?? null,
          releaseAt: hold && a.exam.resultReleaseAt ? a.exam.resultReleaseAt.toISOString() : null,
        };
      }),
      modelTests: model.map((e) => ({
        examId: e.id,
        title: e.title,
        windowStartAt: e.windowStartAt?.toISOString() ?? null,
        windowEndAt: e.windowEndAt?.toISOString() ?? null,
        ranked: e.ranked,
        premium: e.requiredFeature !== null,
        questionCount: e._count.questions,
        durationMinutes: Math.max(1, Math.round(e.durationSeconds / 60)),
      })),
    }),
  };
}
