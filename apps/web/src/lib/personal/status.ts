import type { PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import {
  statusResponseSchema,
  type QuestionStatus,
  type StatusResponse,
} from '@/dto/student/personal';
import { authorize, type AuthUser } from '../auth/authorize';

// Per-question personal status (PRD C.10, K.7; DESIGN_SYSTEM "Personal status dot"). Loaded by the browser after
// hydration for signed-in students, never in HTML. ○ unseen / ✓ last answer correct / ✗ last answer wrong, plus
// whether the question is bookmarked. The option the student chose is never returned.

export type StatusOutcome =
  | { status: 200; body: StatusResponse }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

export async function loadQuestionStatuses(
  prisma: PrismaClient,
  user: AuthUser | null,
  codes: string[],
): Promise<StatusOutcome> {
  const d = authorize(user, 'practice.use');
  if (!d.ok || !user)
    return d.ok || d.reason === 'unauthenticated'
      ? { status: 401, code: 'LOGIN_REQUIRED' }
      : { status: 403, code: 'FORBIDDEN' };
  const rows = await prisma.question.findMany({
    where: { publicCode: { in: codes }, ...PUBLIC_QUESTION_WHERE },
    select: {
      publicCode: true,
      userStates: {
        where: { userId: user.id },
        select: { attempts: true, lastWasCorrect: true },
        take: 1,
      },
      bookmarks: { where: { userId: user.id }, select: { userId: true }, take: 1 },
    },
    take: codes.length,
  });
  const items: StatusResponse['items'] = {};
  for (const r of rows) {
    const s = r.userStates[0];
    const status: QuestionStatus =
      !s || s.attempts === 0 ? 'unseen' : s.lastWasCorrect === false ? 'wrong' : 'correct';
    items[r.publicCode] = { status, bookmarked: r.bookmarks.length > 0 };
  }
  return { status: 200, body: statusResponseSchema.parse({ items }) };
}
