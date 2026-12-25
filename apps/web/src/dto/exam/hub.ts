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
  })
  .strict();

export const HUB_PAST_MAX = 20;

export const hubSchema = z
  .object({
    serverNow: z.iso.datetime(),
    open: z.array(hubOpenSchema).max(20),
    past: z.array(hubPastSchema).max(HUB_PAST_MAX),
    /** Platform model tests arrive with P2-S6b; the list is empty until then. */
    modelTests: z.array(z.never()).max(0),
  })
  .strict();
export type HubDTO = z.infer<typeof hubSchema>;
