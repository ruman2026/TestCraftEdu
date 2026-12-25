import type { Prisma } from '@hsc/db';
import { recordPracticeAnswer } from '../practice/record';
import { dhakaDay } from '../reveal/guest-limits';

// Exam scoring (PRD D.6 "Scoring rule", G.8, G.11, D.10). Idempotent by construction:
//
//   - The caller holds `SELECT … FOR UPDATE` on the ExamAttempt row, so two scorings of one attempt never interleave.
//   - Totals are recomputed from the stored answers every time.
//   - Student state (UserQuestionState, MistakeEntry, DailyActivity) moves only by the DIFFERENCE between each item's
//     previous outcome (the isCorrect left on its AttemptAnswer by the last scoring) and its new outcome. A repeated
//     scoring, or the same late batch applied three times, finds no difference and writes nothing.
//
// This is the only module that reads McqAnswerKey for exams. It runs inside submit / sweeper / late-sync
// transactions, and its result reaches the browser only through the post-submission result and review DTOs.

type Tx = Prisma.TransactionClient;
type Outcome = 'NONE' | 'CORRECT' | 'WRONG';

export interface ScoreSummary {
  scoreTotal: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  /** Items whose outcome differed from the previous scoring (0 on a repeat). */
  changedItems: number;
}

const cents = (d: Prisma.Decimal | number): number => Math.round(Number(d) * 100);

export async function scoreAttempt(
  tx: Tx,
  attemptId: string,
  masteryStreak: number,
): Promise<ScoreSummary> {
  const attempt = await tx.examAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: {
      userId: true,
      startedAt: true,
      submittedAt: true,
      scoreTotal: true,
      exam: { select: { allowNegativeTotal: true, durationSeconds: true, kind: true } },
      items: {
        select: {
          id: true,
          questionId: true,
          questionVersionId: true,
          marks: true,
          negativeMarks: true,
          answer: { select: { selectedOptionId: true, isCorrect: true } },
          questionVersion: { select: { answerKey: { select: { correctOptionId: true } } } },
        },
        orderBy: { position: 'asc' },
      },
    },
  });
  const when = attempt.submittedAt ?? new Date();
  const firstScoring = attempt.scoreTotal === null;

  let totalCents = 0;
  let correct = 0;
  let wrong = 0;
  let changedItems = 0;

  for (const it of attempt.items) {
    const selected = it.answer?.selectedOptionId ?? null;
    const keyId = it.questionVersion.answerKey?.correctOptionId ?? null;
    const next: Outcome =
      selected === null ? 'NONE' : keyId !== null && selected === keyId ? 'CORRECT' : 'WRONG';
    // A cleared answer keeps the isCorrect of the scoring before it, which is what `prev` must read.
    const stored = it.answer?.isCorrect ?? null;
    const previous: Outcome = stored === null ? 'NONE' : stored ? 'CORRECT' : 'WRONG';

    const awarded =
      next === 'CORRECT' ? cents(it.marks) : next === 'WRONG' ? -cents(it.negativeMarks) : 0;
    totalCents += awarded;
    if (next === 'CORRECT') correct++;
    else if (next === 'WRONG') wrong++;

    if (it.answer) {
      await tx.attemptAnswer.update({
        where: { attemptItemId: it.id },
        data: {
          isCorrect: next === 'NONE' ? null : next === 'CORRECT',
          awardedMarks: next === 'NONE' ? null : awarded / 100,
        },
      });
    }
    if (previous === next) continue;
    changedItems++;
    // A Model Test never writes student state (UserQuestionState, MistakeEntry, DailyActivity answered/correct): its
    // results are withheld until `resultReleaseAt`, and My Mistakes / status dots would otherwise show right and wrong
    // before then. `examOnly` questions must not enter practice state either (PRD D.3.1). [LD-PENDING: a release-time
    // job could record released model tests into My Mistakes for the non-examOnly questions.]
    if (attempt.exam.kind === 'MODEL_TEST') continue;
    await applyTransition(tx, {
      userId: attempt.userId,
      questionId: it.questionId,
      versionId: it.questionVersionId,
      selectedOptionId: selected,
      from: previous,
      to: next,
      when,
      masteryStreak,
    });
  }

  if (firstScoring) {
    const used = Math.max(0, Math.ceil((when.getTime() - attempt.startedAt.getTime()) / 60_000));
    const minutes = Math.min(used, Math.ceil(attempt.exam.durationSeconds / 60));
    if (minutes > 0)
      await tx.$executeRaw`
        INSERT INTO "DailyActivity" ("userId", "day", "examMinutes")
        VALUES (${attempt.userId}::uuid, ${dhakaDay(when)}::date, ${minutes})
        ON CONFLICT ("userId", "day") DO UPDATE SET
          "examMinutes" = "DailyActivity"."examMinutes" + EXCLUDED."examMinutes"`;
  }

  const unanswered = attempt.items.length - correct - wrong;
  const scoreTotal = Math.max(attempt.exam.allowNegativeTotal ? -Infinity : 0, totalCents) / 100;
  await tx.examAttempt.update({
    where: { id: attemptId },
    data: { scoreTotal, correctCount: correct, wrongCount: wrong, unansweredCount: unanswered },
  });
  return {
    scoreTotal,
    correctCount: correct,
    wrongCount: wrong,
    unansweredCount: unanswered,
    changedItems,
  };
}

interface Transition {
  userId: string;
  questionId: string;
  versionId: string;
  selectedOptionId: string | null;
  from: Outcome;
  to: Outcome;
  when: Date;
  masteryStreak: number;
}

async function applyTransition(tx: Tx, t: Transition): Promise<void> {
  const day = dhakaDay(t.when);
  if (t.from === 'NONE' && t.selectedOptionId !== null && t.to !== 'NONE') {
    // A first outcome: exactly what a practice answer records (state, mistake, today's activity).
    await recordPracticeAnswer(tx, {
      userId: t.userId,
      questionId: t.questionId,
      versionId: t.versionId,
      selectedOptionId: t.selectedOptionId,
      isCorrect: t.to === 'CORRECT',
      now: t.when,
      masteryStreak: t.masteryStreak,
      source: 'EXAM',
    });
    return;
  }
  if (t.from === 'CORRECT' && t.to === 'WRONG') {
    await tx.$executeRaw`
      UPDATE "UserQuestionState" SET "correctCount" = greatest("correctCount" - 1, 0),
        "consecutiveCorrect" = 0, "lastWasCorrect" = false,
        "lastSelectedOptionId" = ${t.selectedOptionId}::uuid, "lastVersionId" = ${t.versionId}::uuid
      WHERE "userId" = ${t.userId}::uuid AND "questionId" = ${t.questionId}::uuid`;
    await tx.$executeRaw`
      INSERT INTO "MistakeEntry" ("userId", "questionId", "wrongCount", "firstWrongAt", "lastWrongAt", "status", "lastSource")
      VALUES (${t.userId}::uuid, ${t.questionId}::uuid, 1, ${t.when}, ${t.when},
        'ACTIVE'::"MistakeStatus", 'EXAM'::"MistakeSource")
      ON CONFLICT ("userId", "questionId") DO UPDATE SET
        "wrongCount" = "MistakeEntry"."wrongCount" + 1, "lastWrongAt" = EXCLUDED."lastWrongAt",
        "status" = 'ACTIVE'::"MistakeStatus", "lastSource" = 'EXAM'::"MistakeSource"`;
    await tx.$executeRaw`
      UPDATE "DailyActivity" SET "correct" = greatest("correct" - 1, 0)
      WHERE "userId" = ${t.userId}::uuid AND "day" = ${day}::date`;
    return;
  }
  if (t.from === 'WRONG' && t.to === 'CORRECT') {
    await tx.$executeRaw`
      UPDATE "UserQuestionState" SET "correctCount" = "correctCount" + 1, "consecutiveCorrect" = 1,
        "lastWasCorrect" = true,
        "lastSelectedOptionId" = ${t.selectedOptionId}::uuid, "lastVersionId" = ${t.versionId}::uuid
      WHERE "userId" = ${t.userId}::uuid AND "questionId" = ${t.questionId}::uuid`;
    await takeBackMistake(tx, t);
    await tx.$executeRaw`
      UPDATE "DailyActivity" SET "correct" = "correct" + 1
      WHERE "userId" = ${t.userId}::uuid AND "day" = ${day}::date`;
    return;
  }
  if (t.to === 'NONE') {
    // A late sync cleared an answer that had been scored: take that one answer back out.
    const wasCorrect = t.from === 'CORRECT' ? 1 : 0;
    await tx.$executeRaw`
      UPDATE "UserQuestionState" SET "attempts" = greatest("attempts" - 1, 0),
        "correctCount" = greatest("correctCount" - ${wasCorrect}, 0)
      WHERE "userId" = ${t.userId}::uuid AND "questionId" = ${t.questionId}::uuid`;
    if (t.from === 'WRONG') await takeBackMistake(tx, t);
    await tx.$executeRaw`
      UPDATE "DailyActivity" SET "answered" = greatest("answered" - 1, 0),
        "correct" = greatest("correct" - ${wasCorrect}, 0)
      WHERE "userId" = ${t.userId}::uuid AND "day" = ${day}::date`;
    return;
  }
  // NONE -> answered with no stored selection cannot happen (an outcome needs a selection); nothing to do.
}

/** One fewer recorded wrong answer; a question that is no longer wrong anywhere leaves My Mistakes. */
async function takeBackMistake(tx: Tx, t: Transition): Promise<void> {
  await tx.$executeRaw`
    UPDATE "MistakeEntry" SET "wrongCount" = greatest("wrongCount" - 1, 1),
      "status" = CASE WHEN "wrongCount" - 1 <= 0 THEN 'REMOVED'::"MistakeStatus" ELSE "status" END
    WHERE "userId" = ${t.userId}::uuid AND "questionId" = ${t.questionId}::uuid`;
}
