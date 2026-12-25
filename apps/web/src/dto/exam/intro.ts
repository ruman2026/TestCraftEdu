import { z } from 'zod';

// STU-05 `/exams/[examId]`: facts of the student's own exam before they start. No question content, no answers.
export const examIntroSchema = z
  .object({
    examId: z.uuid(),
    title: z.string(),
    kind: z.enum(['CUSTOM', 'BOARD_PAPER', 'MODEL_TEST', 'TEACHER']),
    questionCount: z.number().int().nonnegative(),
    durationMinutes: z.number().int().positive(),
    marksPerCorrect: z.number().nonnegative(),
    negativeMarks: z.number().nonnegative(),
    ranked: z.boolean(),
    /** Platform model test facts (STU-05); null/false/OPEN for a student's own exam. */
    windowStartAt: z.iso.datetime().nullable(),
    windowEndAt: z.iso.datetime().nullable(),
    premium: z.boolean(),
    maxAttempts: z.number().int().positive().nullable(),
    attemptsUsed: z.number().int().nonnegative(),
    availability: z.enum(['OPEN', 'NOT_YET', 'CLOSED', 'ATTEMPTS_USED']),
    /** When results open for a model test with a release time (the intro tells the student). */
    releaseAt: z.iso.datetime().nullable(),
    /** An attempt of this exam already in progress: the screen offers "চালিয়ে যাও". */
    openAttemptId: z.uuid().nullable(),
  })
  .strict();
export type ExamIntroDTO = z.infer<typeof examIntroSchema>;
