import type { Prisma } from '@hsc/db';
import { z } from 'zod';
import { PUBLIC_CODE_PATTERN } from '@/dto/public/questions';

// Practice check DTO (PRD C.4, K.7, L.1, L.2). One of the few modules allowed to read answer-bearing data (see
// lib/questions/answer-tables.test.ts). Only the practice check service imports it, and only after the student's
// answer is recorded. The public DTO exposes option positions, never option ids: the server resolves the id from the
// version the page showed (N.4.1 #8).

export const practiceCheckInput = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    /** The version the student saw; a newer current version answers 409 VERSION_CHANGED. */
    versionNo: z.number().int().positive().max(100_000),
    /** 1-based option position as rendered. */
    selectedPosition: z.number().int().positive().max(8),
  })
  .strict();
export type PracticeCheckInput = z.infer<typeof practiceCheckInput>;

const html = z.string();

export const practiceCheckSchema = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    versionNo: z.number().int().positive(),
    selectedPosition: z.number().int().positive(),
    correctPosition: z.number().int().positive(),
    isCorrect: z.boolean(),
    explanation: z
      .object({
        tier: z.number().int(),
        conceptHtml: html.nullable(),
        reasoningHtml: html.nullable(),
        misconceptionHtml: html.nullable(),
      })
      .strict()
      .nullable(),
    /** "Why this option is right or wrong", by option position. */
    optionNotes: z
      .array(z.object({ position: z.number().int().positive(), noteHtml: html }).strict())
      .max(8),
    aiAssisted: z.boolean(),
  })
  .strict();
export type PracticeCheckDTO = z.infer<typeof practiceCheckSchema>;

/** The current version with its options (ids for recording), key and explanations. */
export const practiceKeySelect = {
  id: true,
  publicCode: true,
  type: true,
  currentVersion: {
    select: {
      id: true,
      versionNo: true,
      humanCheckedAt: true,
      answerKey: { select: { correctOptionId: true } },
      explanation: {
        select: {
          tier: true,
          conceptHtml: true,
          reasoningHtml: true,
          misconceptionHtml: true,
          origin: true,
        },
      },
      options: {
        select: { id: true, position: true, explanation: { select: { noteHtml: true } } },
        orderBy: { position: 'asc' },
      },
    },
  },
} as const satisfies Prisma.QuestionSelect;

export type PracticeKeyRow = Prisma.QuestionGetPayload<{ select: typeof practiceKeySelect }>;

export type GradeResult =
  | { ok: true; versionId: string; selectedOptionId: string; isCorrect: boolean }
  | { ok: false; code: 'NOT_FOUND' | 'VERSION_CHANGED' | 'BAD_OPTION' };

/** Grade one answer against the row; pure, so the version and position rules are unit-tested. */
export function gradeAnswer(row: PracticeKeyRow, input: PracticeCheckInput): GradeResult {
  const v = row.currentVersion;
  if (!v || row.type !== 'MCQ' || !v.answerKey) return { ok: false, code: 'NOT_FOUND' };
  if (v.versionNo !== input.versionNo) return { ok: false, code: 'VERSION_CHANGED' };
  const selected = v.options.find((o) => o.position === input.selectedPosition);
  if (!selected) return { ok: false, code: 'BAD_OPTION' };
  return {
    ok: true,
    versionId: v.id,
    selectedOptionId: selected.id,
    isCorrect: selected.id === v.answerKey.correctOptionId,
  };
}

const aiOrigin = (o: string | undefined) => o === 'AI_DRAFTED' || o === 'AI_DRAFTED_HUMAN_EDITED';

/** Built only after the answer is recorded. Null when the row cannot be answered. */
export function toPracticeCheckDTO(
  row: PracticeKeyRow,
  input: PracticeCheckInput,
  isCorrect: boolean,
): PracticeCheckDTO | null {
  const v = row.currentVersion;
  const correct = v?.options.find((o) => o.id === v.answerKey?.correctOptionId);
  if (!v || !correct) return null;
  return practiceCheckSchema.parse({
    publicCode: row.publicCode,
    versionNo: v.versionNo,
    selectedPosition: input.selectedPosition,
    correctPosition: correct.position,
    isCorrect,
    explanation: v.explanation
      ? {
          tier: v.explanation.tier,
          conceptHtml: v.explanation.conceptHtml,
          reasoningHtml: v.explanation.reasoningHtml,
          misconceptionHtml: v.explanation.misconceptionHtml,
        }
      : null,
    optionNotes: v.options.flatMap((o) =>
      o.explanation ? [{ position: o.position, noteHtml: o.explanation.noteHtml }] : [],
    ),
    aiAssisted: v.humanCheckedAt !== null && aiOrigin(v.explanation?.origin),
  });
}
