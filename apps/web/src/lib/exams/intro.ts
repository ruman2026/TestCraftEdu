import type { PrismaClient } from '@hsc/db';
import { examIntroSchema, type ExamIntroDTO } from '@/dto/exam/intro';
import { authorize, type AuthUser } from '../auth/authorize';

export type IntroOutcome =
  | { status: 200; body: ExamIntroDTO }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' };

/**
 * STU-05: the student's own custom or board-paper exam, or a platform Model Test (P2-S6b). Teacher exams answer 404 until
 * Phase 3. Explicit select; no question rows are read, only their count.
 */
export async function loadExamIntro(
  prisma: PrismaClient,
  user: AuthUser | null,
  examId: string,
  now: Date = new Date(),
): Promise<IntroOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (!authorize(user, 'practice.use').ok) return { status: 403, code: 'FORBIDDEN' };
  const exam = await prisma.exam.findFirst({
    where: {
      id: examId,
      OR: [
        { createdById: user.id, kind: { in: ['CUSTOM', 'BOARD_PAPER'] }, status: 'PUBLISHED' },
        // A platform Model Test is open to every signed-in student; a CLOSED one still shows "পরীক্ষার সময় শেষ".
        { kind: 'MODEL_TEST', status: { in: ['PUBLISHED', 'CLOSED'] } },
      ],
    },
    select: {
      id: true,
      title: true,
      kind: true,
      durationSeconds: true,
      marksPerCorrect: true,
      negativeMarksPerWrong: true,
      ranked: true,
      status: true,
      windowStartAt: true,
      windowEndAt: true,
      maxAttemptsPerUser: true,
      requiredFeature: true,
      resultReleaseAt: true,
      _count: { select: { questions: true } },
      attempts: {
        where: { userId: user.id, status: 'IN_PROGRESS' },
        select: { id: true },
        take: 1,
      },
    },
  });
  if (!exam) return { status: 404, code: 'NOT_FOUND' };
  const open = exam.attempts[0]?.id ?? null;
  const used = await prisma.examAttempt.count({ where: { examId: exam.id, userId: user.id } });
  const availability =
    open !== null
      ? 'OPEN'
      : exam.status !== 'PUBLISHED' || (exam.windowEndAt !== null && exam.windowEndAt <= now)
        ? 'CLOSED'
        : exam.windowStartAt !== null && exam.windowStartAt > now
          ? 'NOT_YET'
          : exam.maxAttemptsPerUser !== null && used >= exam.maxAttemptsPerUser
            ? 'ATTEMPTS_USED'
            : 'OPEN';
  return {
    status: 200,
    body: examIntroSchema.parse({
      examId: exam.id,
      title: exam.title,
      kind: exam.kind,
      questionCount: exam._count.questions,
      durationMinutes: Math.max(1, Math.round(exam.durationSeconds / 60)),
      marksPerCorrect: Number(exam.marksPerCorrect),
      negativeMarks: Number(exam.negativeMarksPerWrong),
      ranked: exam.ranked,
      windowStartAt: exam.windowStartAt?.toISOString() ?? null,
      windowEndAt: exam.windowEndAt?.toISOString() ?? null,
      premium: exam.requiredFeature !== null,
      maxAttempts: exam.maxAttemptsPerUser,
      attemptsUsed: used,
      availability,
      releaseAt: exam.resultReleaseAt?.toISOString() ?? null,
      openAttemptId: open,
    }),
  };
}
