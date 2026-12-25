import type { Prisma, PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import {
  gradeAnswer,
  practiceKeySelect,
  toPracticeCheckDTO,
  type PracticeCheckDTO,
  type PracticeCheckInput,
} from '@/dto/student/practice-check';
import { authorize, type AuthUser } from '../auth/authorize';
import { hasOpenAttemptWith } from '../reveal/reveal';
import { consumeGuestBudget, dhakaDay, type GuestIdentity } from '../reveal/guest-limits';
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
  | { status: 429; code: 'GUEST_LIMIT_REACHED' };

export interface PracticeCaller {
  user: AuthUser | null;
  /** Required for guests. */
  guest: GuestIdentity | null;
  ipScopeKey: string;
}

type Tx = Prisma.TransactionClient;

/**
 * One answer, one transaction (D.10): UserQuestionState, MistakeEntry and DailyActivity move together or not at all.
 * Increments are single-statement upserts, so two concurrent checks of the same question never lose an update.
 */
export async function recordPracticeAnswer(
  tx: Tx,
  a: {
    userId: string;
    questionId: string;
    versionId: string;
    selectedOptionId: string;
    isCorrect: boolean;
    now: Date;
    masteryStreak: number;
  },
): Promise<void> {
  const ok = a.isCorrect ? 1 : 0;
  const rows = await tx.$queryRaw<{ consecutiveCorrect: number }[]>`
    INSERT INTO "UserQuestionState" ("userId", "questionId", "firstSeenAt", "lastAnsweredAt",
      "lastSelectedOptionId", "lastWasCorrect", "attempts", "correctCount", "consecutiveCorrect", "lastVersionId")
    VALUES (${a.userId}::uuid, ${a.questionId}::uuid, ${a.now}, ${a.now},
      ${a.selectedOptionId}::uuid, ${a.isCorrect}, 1, ${ok}, ${ok}, ${a.versionId}::uuid)
    ON CONFLICT ("userId", "questionId") DO UPDATE SET
      "lastAnsweredAt" = EXCLUDED."lastAnsweredAt",
      "lastSelectedOptionId" = EXCLUDED."lastSelectedOptionId",
      "lastWasCorrect" = EXCLUDED."lastWasCorrect",
      "attempts" = "UserQuestionState"."attempts" + 1,
      "correctCount" = "UserQuestionState"."correctCount" + EXCLUDED."correctCount",
      "consecutiveCorrect" = CASE WHEN EXCLUDED."lastWasCorrect"
        THEN "UserQuestionState"."consecutiveCorrect" + 1 ELSE 0 END,
      "lastVersionId" = EXCLUDED."lastVersionId"
    RETURNING "consecutiveCorrect"`;
  const streak = rows[0]?.consecutiveCorrect ?? 0;

  if (!a.isCorrect) {
    // C.7: a wrong answer enters (or re-enters) My Mistakes.
    await tx.$executeRaw`
      INSERT INTO "MistakeEntry" ("userId", "questionId", "wrongCount", "firstWrongAt", "lastWrongAt", "status", "lastSource")
      VALUES (${a.userId}::uuid, ${a.questionId}::uuid, 1, ${a.now}, ${a.now},
        'ACTIVE'::"MistakeStatus", 'PRACTICE'::"MistakeSource")
      ON CONFLICT ("userId", "questionId") DO UPDATE SET
        "wrongCount" = "MistakeEntry"."wrongCount" + 1,
        "lastWrongAt" = EXCLUDED."lastWrongAt",
        "status" = 'ACTIVE'::"MistakeStatus",
        "lastSource" = 'PRACTICE'::"MistakeSource"`;
  } else if (streak >= a.masteryStreak) {
    // C.7: correct `mistakeMasteryStreak` times in a row (a wrong answer resets the streak) -> mastered.
    await tx.$executeRaw`
      UPDATE "MistakeEntry" SET "status" = 'MASTERED'::"MistakeStatus"
      WHERE "userId" = ${a.userId}::uuid AND "questionId" = ${a.questionId}::uuid
        AND "status" = 'ACTIVE'::"MistakeStatus"`;
  }

  // C.10: today's figures, by Asia/Dhaka calendar day. goalMet is set in the same statement from the student's
  // dailyGoal (10..200), and once a day has met its goal it stays met (a later goal change never un-meets it).
  await tx.$executeRaw`
    INSERT INTO "DailyActivity" ("userId", "day", "answered", "correct", "goalMet")
    VALUES (${a.userId}::uuid, ${dhakaDay(a.now)}::date, 1, ${ok},
      1 >= (SELECT "dailyGoal" FROM "User" WHERE id = ${a.userId}::uuid))
    ON CONFLICT ("userId", "day") DO UPDATE SET
      "answered" = "DailyActivity"."answered" + 1,
      "correct" = "DailyActivity"."correct" + EXCLUDED."correct",
      "goalMet" = "DailyActivity"."goalMet"
        OR "DailyActivity"."answered" + 1 >= (SELECT "dailyGoal" FROM "User" WHERE id = ${a.userId}::uuid)`;
}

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
    await prisma.$transaction((tx) =>
      recordPracticeAnswer(tx, {
        userId,
        questionId: visible.id,
        versionId: grade.versionId,
        selectedOptionId: grade.selectedOptionId,
        isCorrect: grade.isCorrect,
        now,
        masteryStreak: settings.masteryStreak,
      }),
    );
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
