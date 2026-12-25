import type { Prisma } from '@hsc/db';
import { dhakaDay } from '../reveal/guest-limits';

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
    /** P2-S6a: exam scoring records its answers through the same writes (PRD G.11). */
    source?: 'PRACTICE' | 'EXAM';
  },
): Promise<void> {
  const source = a.source ?? 'PRACTICE';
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
        'ACTIVE'::"MistakeStatus", ${source}::"MistakeSource")
      ON CONFLICT ("userId", "questionId") DO UPDATE SET
        "wrongCount" = "MistakeEntry"."wrongCount" + 1,
        "lastWrongAt" = EXCLUDED."lastWrongAt",
        "status" = 'ACTIVE'::"MistakeStatus",
        "lastSource" = ${source}::"MistakeSource"`;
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

