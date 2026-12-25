import { z } from 'zod';

// Post-submission DTOs (PRD G.9 #9, G.11, STU-07, STU-08). These are the ONLY exam DTOs that carry correctness, the
// correct answer and explanations, and they are built only for an attempt that is no longer IN_PROGRESS. The (exam)
// route group (the live runner) is lint-blocked from importing this file, so a correct answer can never be bundled with
// the attempt shell. Reads McqAnswerKey and QuestionExplanation through lib/exams/result.ts only
// (lib/questions/answer-tables.test.ts allow-list).

const status = z.enum(['SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED_EMPTY', 'VOIDED']);

export const chapterBreakdownSchema = z
  .object({
    chapterId: z.uuid(),
    chapterNo: z.number().int().nonnegative(),
    nameBn: z.string(),
    total: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
  })
  .strict();

export const resultSchema = z
  .object({
    state: z.literal('READY'),
    attemptId: z.uuid(),
    examTitle: z.string(),
    examKind: z.enum(['CUSTOM', 'BOARD_PAPER', 'MODEL_TEST', 'TEACHER']),
    status,
    lateSyncApplied: z.boolean(),
    scoreTotal: z.number(),
    maxScore: z.number().nonnegative(),
    correctCount: z.number().int().nonnegative(),
    wrongCount: z.number().int().nonnegative(),
    unansweredCount: z.number().int().nonnegative(),
    /** Marks taken off for wrong answers (a positive number; 0 without negative marking). */
    negativeTotal: z.number().nonnegative(),
    secondsUsed: z.number().int().nonnegative(),
    submittedAt: z.iso.datetime(),
    /** The student can still late-sync answers (unranked, not yet finalized): the page says the result may update. */
    mayUpdate: z.boolean(),
    chapters: z.array(chapterBreakdownSchema).max(60),
  })
  .strict();
export type ResultDTO = z.infer<typeof resultSchema>;

/** Model tests with `resultReleaseAt` (P2-S6b) show only this until the release time (STU-07). */
export const resultWaitingSchema = z
  .object({
    state: z.literal('WAITING'),
    attemptId: z.uuid(),
    examTitle: z.string(),
    releaseAt: z.iso.datetime(),
  })
  .strict();

export const resultResponseSchema = z.discriminatedUnion('state', [
  resultSchema,
  resultWaitingSchema,
]);
export type ResultResponseDTO = z.infer<typeof resultResponseSchema>;

// ───────── review ─────────

export const REVIEW_PAGE_MAX = 50;

export const reviewInput = z
  .object({
    after: z.coerce.number().int().min(0).max(1000).default(0),
    limit: z.coerce.number().int().min(1).max(REVIEW_PAGE_MAX).default(REVIEW_PAGE_MAX),
  })
  .strict();

const explanationSchema = z
  .object({
    tier: z.number().int(),
    conceptHtml: z.string().nullable(),
    reasoningHtml: z.string().nullable(),
    misconceptionHtml: z.string().nullable(),
  })
  .strict();

export const reviewItemSchema = z
  .object({
    itemId: z.uuid(),
    position: z.number().int().positive(),
    publicCode: z.string(),
    /** An exam-only question has no public page: the review offers no link to it (PRD D.3.1). */
    examOnly: z.boolean(),
    language: z.enum(['BN', 'EN']),
    stemHtml: z.string(),
    mcqFormat: z.enum(['STANDARD', 'MULTIPLE_COMPLETION']).nullable(),
    stimulus: z
      .object({ id: z.uuid(), titleBn: z.string().nullable(), bodyHtml: z.string() })
      .strict()
      .nullable(),
    marks: z.number().nonnegative(),
    awardedMarks: z.number(),
    /** null = not answered. */
    isCorrect: z.boolean().nullable(),
    /** Display positions (1-based, in the order the student saw). */
    selectedIndex: z.number().int().positive().nullable(),
    correctIndex: z.number().int().positive(),
    options: z
      .array(z.object({ bodyHtml: z.string(), noteHtml: z.string().nullable() }).strict())
      .min(2)
      .max(6),
    explanation: explanationSchema.nullable(),
    /** A later version corrected this question's answer key (PRD E.2). `correctedIndex` null = options changed. */
    correction: z
      .object({
        correctedIndex: z.number().int().positive().nullable(),
        correctedPosition: z.number().int().positive(),
        newVersionNo: z.number().int().positive(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type ReviewItemDTO = z.infer<typeof reviewItemSchema>;

export const reviewPageSchema = z
  .object({
    attemptId: z.uuid(),
    examTitle: z.string(),
    total: z.number().int().nonnegative(),
    wrongCount: z.number().int().nonnegative(),
    unansweredCount: z.number().int().nonnegative(),
    items: z.array(reviewItemSchema).max(REVIEW_PAGE_MAX),
    /** Pass as `after` for the next page; null = last page. */
    nextAfter: z.number().int().nullable(),
  })
  .strict();
export type ReviewPageDTO = z.infer<typeof reviewPageSchema>;
