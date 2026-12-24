import type { Prisma } from '@hsc/db';
import { z } from 'zod';

// Reveal DTO (PRD K.7, L.2, C.4). This is one of the few modules allowed to read answer-bearing tables
// (see lib/questions/answer-tables.test.ts). Only the reveal service imports it; public browse never does.

const html = z.string();

export const mcqRevealSchema = z
  .object({
    type: z.literal('MCQ'),
    publicCode: z.string(),
    versionNo: z.number().int().positive(),
    /** 1-based position of the correct option among the options of the version the page showed. */
    correctPosition: z.number().int().positive(),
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
    /** PRD Q14: AI-drafted content that a person has checked shows a subtle footer note. */
    aiAssisted: z.boolean(),
  })
  .strict();

export const cqRevealSchema = z
  .object({
    type: z.literal('CQ'),
    publicCode: z.string(),
    versionNo: z.number().int().positive(),
    answers: z
      .array(
        z
          .object({
            label: z.enum(['KA', 'KHA', 'GA', 'GHA']),
            position: z.number().int().positive(),
            answerHtml: html,
          })
          .strict(),
      )
      .max(4),
    aiAssisted: z.boolean(),
  })
  .strict();

export const revealSchema = z.discriminatedUnion('type', [mcqRevealSchema, cqRevealSchema]);
export type RevealDTO = z.infer<typeof revealSchema>;

export const revealSelect = {
  publicCode: true,
  type: true,
  currentVersion: {
    select: {
      versionNo: true,
      humanCheckedAt: true,
      answerKey: { select: { correctOption: { select: { position: true } } } },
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
        select: { position: true, explanation: { select: { noteHtml: true } } },
        orderBy: { position: 'asc' },
      },
      subQuestions: {
        select: {
          label: true,
          position: true,
          answer: { select: { answerHtml: true, origin: true } },
        },
        orderBy: { position: 'asc' },
      },
    },
  },
} as const satisfies Prisma.QuestionSelect;

export type RevealRow = Prisma.QuestionGetPayload<{ select: typeof revealSelect }>;

const aiOrigin = (o: string | undefined) => o === 'AI_DRAFTED' || o === 'AI_DRAFTED_HUMAN_EDITED';

/** Null when the row cannot be answered (no key, or a CQ without answers): the caller answers 404. */
export function toRevealDTO(row: RevealRow): RevealDTO | null {
  const v = row.currentVersion;
  if (!v) return null;
  if (row.type === 'MCQ') {
    const key = v.answerKey?.correctOption.position;
    if (key === undefined) return null;
    return revealSchema.parse({
      type: 'MCQ',
      publicCode: row.publicCode,
      versionNo: v.versionNo,
      correctPosition: key,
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
  const answers = v.subQuestions.flatMap((s) =>
    s.answer ? [{ label: s.label, position: s.position, answerHtml: s.answer.answerHtml }] : [],
  );
  if (answers.length === 0) return null;
  return revealSchema.parse({
    type: 'CQ',
    publicCode: row.publicCode,
    versionNo: v.versionNo,
    answers,
    aiAssisted: v.humanCheckedAt !== null && v.subQuestions.some((s) => aiOrigin(s.answer?.origin)),
  });
}
