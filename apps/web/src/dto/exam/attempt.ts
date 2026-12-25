import type { Prisma } from '@hsc/db';
import { z } from 'zod';
import { keyOfOption, optionKey } from '@/lib/exams/order';

// Live-exam DTOs (PRD G.9, N.7). THIS FILE MUST NEVER SELECT OR EXPOSE an answer key, explanation, option note,
// `isCorrect`, `awardedMarks`, or a database option id. Every Prisma `select` below lists its columns; no `include`.
// The client gets per-attempt opaque option keys k1..kN (G.2) and sends `{itemId, optionKey}` back. Every schema is
// `.strict()`, so a field that slips through a select fails validation (500, never a leak). The post-submission DTOs
// (dto/exam/result.ts, dto/exam/review.ts) are the only exam DTOs that carry correctness, and the (exam) route group is
// lint-blocked from importing them.

export const OPTION_KEY_SCHEMA = z.string().regex(/^k[1-6]$/);

export const examItemSchema = z
  .object({
    /** AttemptItem id (not the question id). */
    itemId: z.uuid(),
    position: z.number().int().positive(),
    language: z.enum(['BN', 'EN']),
    stemHtml: z.string(),
    mcqFormat: z.enum(['STANDARD', 'MULTIPLE_COMPLETION']).nullable(),
    marks: z.number().nonnegative(),
    negativeMarks: z.number().nonnegative(),
    stimulus: z
      .object({ id: z.uuid(), titleBn: z.string().nullable(), bodyHtml: z.string() })
      .strict()
      .nullable(),
    options: z
      .array(z.object({ key: OPTION_KEY_SCHEMA, bodyHtml: z.string() }).strict())
      .min(2)
      .max(6),
  })
  .strict();
export type ExamItemDTO = z.infer<typeof examItemSchema>;

/** The columns an exam item needs: content the student sees before answering, and the attempt's own snapshot. */
export const examItemSelect = {
  id: true,
  position: true,
  marks: true,
  negativeMarks: true,
  optionOrder: true,
  questionVersion: {
    select: {
      language: true,
      stemHtml: true,
      mcqFormat: true,
      stimulusGroup: { select: { id: true, titleBn: true, bodyHtml: true } },
      options: { select: { id: true, bodyHtml: true } },
    },
  },
} as const satisfies Prisma.AttemptItemSelect;

export type ExamItemRow = Prisma.AttemptItemGetPayload<{ select: typeof examItemSelect }>;

/** Options are emitted in the attempt's display order under opaque keys; database ids stop here. */
export function toExamItemDTO(row: ExamItemRow): ExamItemDTO {
  const byId = new Map(row.questionVersion.options.map((o) => [o.id, o.bodyHtml]));
  return examItemSchema.parse({
    itemId: row.id,
    position: row.position,
    language: row.questionVersion.language,
    stemHtml: row.questionVersion.stemHtml,
    mcqFormat: row.questionVersion.mcqFormat,
    marks: Number(row.marks),
    negativeMarks: Number(row.negativeMarks),
    stimulus: row.questionVersion.stimulusGroup,
    options: row.optionOrder.flatMap((id, i) => {
      const bodyHtml = byId.get(id);
      return bodyHtml === undefined ? [] : [{ key: optionKey(i), bodyHtml }];
    }),
  });
}

export const savedAnswerSchema = z
  .object({ itemId: z.uuid(), optionKey: OPTION_KEY_SCHEMA.nullable() })
  .strict();

export const DEVICE_STATUS = ['ACTIVE', 'OTHER_DEVICE_ACTIVE'] as const;

/** GET /api/attempts/{id} for an attempt still in progress (PRD G.7). */
export const attemptStateSchema = z
  .object({
    kind: z.literal('IN_PROGRESS'),
    attemptId: z.uuid(),
    examTitle: z.string(),
    examKind: z.enum(['CUSTOM', 'BOARD_PAPER', 'MODEL_TEST', 'TEACHER']),
    ranked: z.boolean(),
    startedAt: z.iso.datetime(),
    deadlineAt: z.iso.datetime(),
    serverNow: z.iso.datetime(),
    durationSeconds: z.number().int().positive(),
    graceSeconds: z.number().int().nonnegative(),
    negativeMarking: z.boolean(),
    deviceStatus: z.enum(DEVICE_STATUS),
    leaseEpoch: z.number().int().positive(),
    /** Highest `seq` the server holds for the current lease; the client re-sends only entries above it. */
    ackSeq: z.number().int().nonnegative(),
    items: z.array(examItemSchema).max(100),
    /** The student's saved choices as option keys (named `saved` so no field is called answer*, PRD N.7). */
    saved: z.array(savedAnswerSchema).max(100),
  })
  .strict();
export type AttemptStateDTO = z.infer<typeof attemptStateSchema>;

/** An attempt that is no longer open: the client goes to the result page (which owns release rules). */
export const attemptFinishedSchema = z
  .object({
    kind: z.literal('FINISHED'),
    attemptId: z.uuid(),
    status: z.enum(['SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED_EMPTY', 'VOIDED']),
  })
  .strict();
export type AttemptFinishedDTO = z.infer<typeof attemptFinishedSchema>;

export const attemptResponseSchema = z.discriminatedUnion('kind', [
  attemptStateSchema,
  attemptFinishedSchema,
]);

/** The saved answers of an attempt as option keys (a selected option that is not in the order is dropped). */
export function toSavedAnswers(
  rows: ReadonlyArray<{ attemptItemId: string; selectedOptionId: string | null }>,
  orderByItem: ReadonlyMap<string, readonly string[]>,
): z.infer<typeof savedAnswerSchema>[] {
  return rows.flatMap((r) => {
    const order = orderByItem.get(r.attemptItemId);
    if (!order) return [];
    return [
      savedAnswerSchema.parse({
        itemId: r.attemptItemId,
        optionKey: keyOfOption(order, r.selectedOptionId),
      }),
    ];
  });
}

// ───────── Requests and save/submit/claim responses ─────────

const deviceId = z.string().min(8).max(64);

export const startAttemptInput = z
  .object({ examId: z.uuid(), deviceId })
  .strict();

export const claimDeviceInput = z.object({ deviceId }).strict();

export const SAVE_BATCH_MAX = 50;

export const saveEntrySchema = z
  .object({
    itemId: z.uuid(),
    optionKey: OPTION_KEY_SCHEMA.nullable(),
    seq: z.number().int().min(0).max(2_000_000_000),
    /** Client time + saved server offset, ms since epoch (G.5). */
    adjustedAnsweredAt: z.number().int().min(0).max(8_640_000_000_000_000),
  })
  .strict();
export type SaveEntry = z.infer<typeof saveEntrySchema>;

export const saveAnswersInput = z
  .object({
    deviceId,
    leaseEpoch: z.number().int().positive(),
    entries: z.array(saveEntrySchema).min(1).max(SAVE_BATCH_MAX),
  })
  .strict();
export type SaveAnswersInput = z.infer<typeof saveAnswersInput>;

export const submitInput = z
  .object({
    deviceId,
    leaseEpoch: z.number().int().positive(),
    /** One uuid per attempt, generated once by the client (G.11). */
    idempotencyKey: z.uuid(),
    /** TIMER = the client reached the deadline; USER = the student pressed "জমা দাও". */
    reason: z.enum(['USER', 'TIMER']),
    entries: z.array(saveEntrySchema).max(SAVE_BATCH_MAX),
  })
  .strict();
export type SubmitInput = z.infer<typeof submitInput>;

export const saveResultSchema = z
  .object({
    ackSeq: z.number().int().nonnegative(),
    serverNow: z.iso.datetime(),
    deadlineAt: z.iso.datetime(),
    status: z.enum(['IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED_EMPTY', 'VOIDED']),
    /** Entries that could not apply (unknown item or key); the others still did. */
    rejected: z
      .array(
        z
          .object({ itemId: z.string(), code: z.enum(['BAD_ITEM', 'BAD_KEY', 'LATE']) })
          .strict(),
      )
      .max(SAVE_BATCH_MAX),
  })
  .strict();
export type SaveResultDTO = z.infer<typeof saveResultSchema>;

export const submitResultSchema = z
  .object({
    attemptId: z.uuid(),
    status: z.enum(['SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED_EMPTY', 'VOIDED']),
    serverNow: z.iso.datetime(),
  })
  .strict();
export type SubmitResultDTO = z.infer<typeof submitResultSchema>;

export const startResultSchema = z
  .object({ attemptId: z.uuid(), resumed: z.boolean(), serverNow: z.iso.datetime() })
  .strict();
export type StartResultDTO = z.infer<typeof startResultSchema>;
