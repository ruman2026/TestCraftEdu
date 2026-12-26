import type { PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import {
  gradeAnswer,
  practiceKeySelect,
  toPracticeCheckDTO,
  type PracticeCheckDTO,
  type PracticeCheckInput,
} from '@/dto/student/practice-check';
import { authorize, type AuthUser } from '../auth/authorize';
import { claimPracticeCheck, planLimitOutcome, type PlanLimitOutcome } from '../plans/limits';
import { hasOpenAttemptWith } from '../reveal/reveal';
import { consumeGuestBudget, type GuestIdentity } from '../reveal/guest-limits';
import { recordPracticeAnswer } from './record';
import { loadPracticeSettings } from './settings';

// Practice check service (PRD C.4, C.7, C.10, D.5, D.10, K.3, K.7, L.2). Order: 404 (not publicly visible, so
// examOnly and drafts never answer) -> authorize -> 409 IN_EXAM (signed-in) -> grade against the version the student
// saw -> guest daily budget, or record the answer (signed-in) -> build the answer DTO. The answer key leaves this
// module only after the answer is recorded (B.2 criterion 3).

export type PracticeCheckOutcome =
  | { status: 200; body: PracticeCheckDTO }
  | { status: 400; code: 'BAD_OPTION' | 'NOT_MCQ' }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 409; code: 'IN_EXAM' | 'VERSION_CHANGED' }
  | { status: 429; code: 'GUEST_LIMIT_REACHED' }
  /** A Free student's daily practice checks are used up (P2-S10a, OV-12): nothing is recorded and no key is returned. */
  | PlanLimitOutcome;

export interface PracticeCaller {
  user: AuthUser | null;
  /** Required for guests. */
  guest: GuestIdentity | null;
  ipScopeKey: string;
}

export { recordPracticeAnswer };

export async function checkPracticeAnswer(
  prisma: PrismaClient,
  input: PracticeCheckInput,
  caller: PracticeCaller,
  now: Date = new Date(),
): Promise<PracticeCheckOutcome> {
  const visible = await prisma.question.findFirst({
    where: { publicCode: input.publicCode, ...PUBLIC_QUESTION_WHERE },
    select: { id: true, type: true },
  });
  if (!visible) return { status: 404, code: 'NOT_FOUND' };

  // C.0: practice is a signed-in capability; guests get the K.3 preview (one session of up to 10 a day).
  const decision = caller.user
    ? authorize(caller.user, 'practice.use')
    : authorize(null, 'content.browse');
  if (!decision.ok) return { status: 403, code: 'FORBIDDEN' };
  if (visible.type !== 'MCQ') return { status: 400, code: 'NOT_MCQ' };

  if (caller.user && (await hasOpenAttemptWith(prisma, caller.user.id, visible.id)))
    return { status: 409, code: 'IN_EXAM' };

  const row = await prisma.question.findUnique({
    where: { id: visible.id },
    select: practiceKeySelect,
  });
  if (!row) return { status: 404, code: 'NOT_FOUND' };
  const grade = gradeAnswer(row, input);
  if (!grade.ok) {
    if (grade.code === 'VERSION_CHANGED') return { status: 409, code: 'VERSION_CHANGED' };
    if (grade.code === 'BAD_OPTION') return { status: 400, code: 'BAD_OPTION' };
    return { status: 404, code: 'NOT_FOUND' };
  }

  const settings = await loadPracticeSettings(prisma);
  if (caller.user) {
    const userId = caller.user.id;
    // The daily allowance is claimed under the user lock in the SAME transaction as the answer record (PRD D.10, I.6):
    // two tabs cannot both pass the same check, and a refused check records nothing.
    const refused = await prisma.$transaction(async (tx): Promise<PlanLimitOutcome | null> => {
      const claim = await claimPracticeCheck(tx, userId, visible.id, now);
      if (!claim.ok) return planLimitOutcome(claim.check);
      await recordPracticeAnswer(tx, {
        userId,
        questionId: visible.id,
        versionId: grade.versionId,
        selectedOptionId: grade.selectedOptionId,
        isCorrect: grade.isCorrect,
        now,
        masteryStreak: settings.masteryStreak,
      });
      return null;
    });
    if (refused) return refused;
  } else {
    if (!caller.guest) return { status: 401, code: 'LOGIN_REQUIRED' };
    const used = await consumeGuestBudget(prisma, {
      budget: 'PRACTICE',
      deviceId: caller.guest.deviceId,
      ipScopeKey: caller.ipScopeKey,
      now,
      perDevicePerDay: settings.guestQuestionsPerDay,
      perIpRangePerDay: settings.guestPerIpRangePerDay,
    });
    if (!used.allowed) return { status: 429, code: 'GUEST_LIMIT_REACHED' };
  }

  const body = toPracticeCheckDTO(row, input, grade.isCorrect);
  return body ? { status: 200, body } : { status: 404, code: 'NOT_FOUND' };
}
