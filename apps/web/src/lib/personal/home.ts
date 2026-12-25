import type { PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE, SINGLE_PAPER_SLUG } from '@/dto/public/questions';
import { practiceHref } from '@/dto/student/practice-session';
import { homeStripsSchema, type HomeStrips } from '@/dto/student/personal';
import { authorize, type AuthUser } from '../auth/authorize';
import { addDays, computeStreak, dhakaKey, STREAK_WINDOW_DAYS } from './streak';

// Home strips for a signed-in student (PRD C.10; PUB-01): where they stopped, today's goal, the streak. Read after
// hydration through a no-store API; the ISR page never has any of it. Deterministic and server-computed (C.10).

export type HomeOutcome =
  { status: 200; body: HomeStrips } | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

export async function loadHomeStrips(
  prisma: PrismaClient,
  user: AuthUser | null,
  now: Date = new Date(),
): Promise<HomeOutcome> {
  const d = authorize(user, 'practice.use');
  if (!d.ok || !user) {
    const unauth = d.ok || d.reason === 'unauthenticated';
    return unauth ? { status: 401, code: 'LOGIN_REQUIRED' } : { status: 403, code: 'FORBIDDEN' };
  }
  const today = dhakaKey(now);
  const since = new Date(`${addDays(today, -STREAK_WINDOW_DAYS)}T00:00:00Z`);

  const [me, days, last] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { dailyGoal: true } }),
    prisma.dailyActivity.findMany({
      where: { userId: user.id, day: { gte: since } },
      select: { day: true, answered: true, goalMet: true },
      orderBy: { day: 'desc' },
      take: STREAK_WINDOW_DAYS + 2,
    }),
    prisma.userQuestionState.findFirst({
      where: {
        userId: user.id,
        lastAnsweredAt: { not: null },
        question: { ...PUBLIC_QUESTION_WHERE },
      },
      orderBy: { lastAnsweredAt: 'desc' },
      select: {
        question: {
          select: {
            mappings: {
              where: {
                chapter: {
                  status: 'ACTIVE',
                  paper: { status: 'ACTIVE', subject: { status: 'ACTIVE' } },
                },
              },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              take: 1,
              select: {
                chapter: {
                  select: {
                    slug: true,
                    nameBn: true,
                    paper: {
                      select: {
                        slug: true,
                        paperNo: true,
                        nameBn: true,
                        subject: { select: { slug: true, nameBn: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const goal = me?.dailyGoal ?? 30;
  const key = (day: Date) => day.toISOString().slice(0, 10);
  const todayRow = days.find((r) => key(r.day) === today);
  const answered = todayRow?.answered ?? 0;
  const streak = computeStreak(
    new Set(days.filter((r) => r.goalMet).map((r) => key(r.day))),
    today,
  );

  const m = last?.question.mappings[0];
  const paper = m?.chapter.paper;
  const resume =
    m && paper
      ? {
          href: practiceHref({
            source: 'chapter',
            subject: paper.subject.slug,
            paper: paper.paperNo === 0 ? SINGLE_PAPER_SLUG : paper.slug,
            chapter: m.chapter.slug,
          }),
          subjectNameBn: paper.subject.nameBn,
          paperNameBn: paper.nameBn,
          chapterNameBn: m.chapter.nameBn,
        }
      : null;

  return {
    status: 200,
    body: homeStripsSchema.parse({
      resume,
      goal: { answered, goal, met: todayRow?.goalMet === true || answered >= goal },
      streak: {
        days: streak.days,
        freezeAvailable: streak.freezeAvailable,
      },
    }),
  };
}
