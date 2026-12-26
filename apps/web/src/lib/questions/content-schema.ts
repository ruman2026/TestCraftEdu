import { z } from 'zod';
import type { QuestionContent } from '@hsc/content-format';

// Structural validation of the question content a server action receives from the editor (CLAUDE.md: Zod on every
// action input). It only guarantees the SHAPE the services index into (arrays are arrays, strings are strings), so a
// hand-made request can never make `richFieldPaths` throw. Business rules (option count, correct option in range,
// marks, Bijoy text, formula errors) stay with `prepareQuestionVersion`, which reports them as field issues. Unknown
// keys pass through on purpose: the form carries hidden fields (explanation tier, sourceRef, generator labels,
// the stimulus hash) unchanged from version to version.

const text = z.string().max(40_000);
const origin = z.enum(['HUMAN', 'AI_DRAFTED', 'AI_DRAFTED_HUMAN_EDITED']);
const language = z.enum(['BN', 'EN']);
const difficulty = z.enum(['EASY', 'MEDIUM', 'HARD']).nullable().optional();

const explanation = z
  .looseObject({
    tier: z.union([z.literal(1), z.literal(2)]),
    concept: text.nullable().optional(),
    reasoning: text.nullable().optional(),
    misconception: text.nullable().optional(),
    sourceRef: z.string().max(500).nullable().optional(),
    origin,
    generatorLabel: z.string().max(200).nullable().optional(),
    styleGuideVersion: z.string().max(100).nullable().optional(),
  })
  .nullable()
  .optional();

const mcq = z.looseObject({
  type: z.literal('MCQ'),
  language,
  stem: text,
  mcqFormat: z.enum(['STANDARD', 'MULTIPLE_COMPLETION']),
  difficulty,
  marks: z.number().finite().min(0).max(1000).optional(),
  options: z.array(z.looseObject({ text })).max(12),
  correctOption: z.number().int().min(0).max(12),
  explanation,
  optionNotes: z
    .array(z.looseObject({ position: z.number().int().min(1).max(12), note: text }))
    .max(12)
    .optional(),
  stimulusContentHash: z.string().max(100).nullable().optional(),
});

const sub = z.looseObject({
  label: z.enum(['KA', 'KHA', 'GA', 'GHA']),
  prompt: text,
  marks: z.number().finite().min(0).max(1000),
  cognitiveLevel: z
    .enum(['KNOWLEDGE', 'COMPREHENSION', 'APPLICATION', 'HIGHER_ABILITY'])
    .nullable()
    .optional(),
  answer: z
    .looseObject({ text, origin, sourceRef: z.string().max(500).nullable().optional() })
    .nullable()
    .optional(),
});

const cq = z.looseObject({
  type: z.literal('CQ'),
  language,
  stem: text,
  difficulty,
  subQuestions: z.array(sub).max(8),
});

/** Typed as the shared content shape: the loose objects only add pass-through keys, never remove a required one. */
export const questionContentSchema = z.discriminatedUnion('type', [
  mcq,
  cq,
]) as unknown as z.ZodType<QuestionContent>;
