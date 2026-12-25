import type { PrismaClient } from '@hsc/db';
import { examIntroSchema, type ExamIntroDTO } from '@/dto/exam/intro';
import { authorize, type AuthUser } from '../auth/authorize';

export type IntroOutcome =
  | { status: 200; body: ExamIntroDTO }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' };

/**
 * STU-05: the student's own custom or board-paper exam. Model tests and teacher exams answer 404 until P2-S6b / Phase 3
 * (the attempt start refuses them too). Explicit select; no question rows are read, only their count.
 */
export async function loadExamIntro(
  prisma: PrismaClient,
  user: AuthUser | null,
  examId: string,
): Promise<IntroOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (!authorize(user, 'practice.use').ok) return { status: 403, code: 'FORBIDDEN' };
  const exam = await prisma.exam.findFirst({
    where: {
      id: examId,
      createdById: user.id,
      kind: { in: ['CUSTOM', 'BOARD_PAPER'] },
      status: 'PUBLISHED',
    },
    select: {
      id: true,
      title: true,
      kind: true,
      durationSeconds: true,
      marksPerCorrect: true,
      negativeMarksPerWrong: true,
      ranked: true,
      _count: { select: { questions: true } },
      attempts: {
        where: { userId: user.id, status: 'IN_PROGRESS' },
        select: { id: true },
        take: 1,
      },
    },
  });
  if (!exam) return { status: 404, code: 'NOT_FOUND' };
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
      openAttemptId: exam.attempts[0]?.id ?? null,
    }),
  };
}
