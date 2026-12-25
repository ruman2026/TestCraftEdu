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
    /** An attempt of this exam already in progress: the screen offers "চালিয়ে যাও". */
    openAttemptId: z.uuid().nullable(),
  })
  .strict();
export type ExamIntroDTO = z.infer<typeof examIntroSchema>;
