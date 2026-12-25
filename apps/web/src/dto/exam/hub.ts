import { z } from 'zod';

// STU-03 data (PRD C.9): the student's open attempts and recent finished ones. No answers, no per-item correctness:
// a finished attempt carries only its totals (the same numbers STU-07 shows).

const kind = z.enum(['CUSTOM', 'BOARD_PAPER', 'MODEL_TEST', 'TEACHER']);

export const hubOpenSchema = z
  .object({
    attemptId: z.uuid(),
    examTitle: z.string(),
    examKind: kind,
    deadlineAt: z.iso.datetime(),
  })
  .strict();

export const hubPastSchema = z
  .object({
    attemptId: z.uuid(),
    examTitle: z.string(),
    examKind: kind,
    status: z.enum(['SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED_EMPTY', 'VOIDED']),
    scoreTotal: z.number().nullable(),
    maxScore: z.number().nonnegative(),
    submittedAt: z.iso.datetime().nullable(),
    /** A model test whose results are not released yet: no score is sent, only when it will be (PRD G.9 #9). */
    releaseAt: z.iso.datetime().nullable(),
  })
  .strict();

/** An active or upcoming platform Model Test (STU-03): schedule, ranked badge, Premium tag. No question content. */
export const hubModelTestSchema = z
  .object({
    examId: z.uuid(),
    title: z.string(),
    windowStartAt: z.iso.datetime().nullable(),
    windowEndAt: z.iso.datetime().nullable(),
    ranked: z.boolean(),
    premium: z.boolean(),
    questionCount: z.number().int().nonnegative(),
    durationMinutes: z.number().int().positive(),
  })
  .strict();
export const HUB_MODEL_MAX = 20;

export const HUB_PAST_MAX = 20;

export const hubSchema = z
  .object({
    serverNow: z.iso.datetime(),
    open: z.array(hubOpenSchema).max(20),
    past: z.array(hubPastSchema).max(HUB_PAST_MAX),
    modelTests: z.array(hubModelTestSchema).max(HUB_MODEL_MAX),
  })
  .strict();
export type HubDTO = z.infer<typeof hubSchema>;
