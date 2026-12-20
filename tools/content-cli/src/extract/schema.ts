import { z } from 'zod';

const box = z.array(z.number()).length(4);
const str = z.string().nullish();

/** One figure the model located on the page. `target` says which field of the item it belongs to. */
export const figureSchema = z.object({
  box_2d: box,
  altBn: str,
  /** `stem` | `stimulus` | `option:N` (1-based) | `sub:ক` … */
  target: str,
});

const continuation = {
  continuesFromPreviousPage: z.boolean().nullish(),
  continuesOnNextPage: z.boolean().nullish(),
};

export const mcqItem = z.object({
  kind: z.literal('MCQ'),
  number: z.union([z.string(), z.number()]).nullish(),
  stem: str,
  options: z.array(z.string().nullable()).default([]),
  mcqFormat: z.enum(['STANDARD', 'MULTIPLE_COMPLETION']).nullish(),
  /** Only when the page itself prints the answer next to this question. */
  printedKey: z.union([z.string(), z.number()]).nullish(),
  stimulusRef: str,
  stimulusFromPreviousPage: z.boolean().nullish(),
  figures: z.array(figureSchema).default([]),
  ...continuation,
});

export const cqItem = z.object({
  kind: z.literal('CQ'),
  number: z.union([z.string(), z.number()]).nullish(),
  stem: str,
  subQuestions: z
    .array(
      z.object({
        label: str,
        prompt: str,
        marks: z.union([z.number(), z.string()]).nullish(),
        cognitiveLevel: str,
      }),
    )
    .default([]),
  figures: z.array(figureSchema).default([]),
  ...continuation,
});

export const stimulusItem = z.object({
  kind: z.literal('STIMULUS'),
  ref: str,
  title: str,
  text: str,
  figures: z.array(figureSchema).default([]),
  ...continuation,
});

/** A printed answer table ("উত্তরমালা"): question number → printed key. */
export const answerKeyItem = z.object({
  kind: z.literal('ANSWER_KEY'),
  entries: z
    .array(
      z.object({
        number: z.union([z.string(), z.number()]),
        key: z.union([z.string(), z.number()]),
      }),
    )
    .default([]),
});

export const pageReply = z.object({
  items: z
    .array(z.discriminatedUnion('kind', [mcqItem, cqItem, stimulusItem, answerKeyItem]))
    .default([]),
});

export type FigureReply = z.infer<typeof figureSchema>;
export type McqItem = z.infer<typeof mcqItem>;
export type CqItem = z.infer<typeof cqItem>;
export type StimulusItem = z.infer<typeof stimulusItem>;
export type PageReply = z.infer<typeof pageReply>;
export type PageItem = PageReply['items'][number];
