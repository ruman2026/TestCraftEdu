import { z } from 'zod';

// STU-04 helper payloads: the টাইপ list of one chapter, and the preview count. Names and counts only.
export const examTopicsSchema = z
  .object({
    topics: z.array(z.object({ slug: z.string(), nameBn: z.string() }).strict()).max(100),
  })
  .strict();
export type ExamTopicsDTO = z.infer<typeof examTopicsSchema>;

export const examPreviewSchema = z
  .object({
    available: z.number().int().nonnegative(),
    selected: z.number().int().nonnegative(),
    overshoot: z.boolean(),
    capped: z.boolean(),
  })
  .strict();
export type ExamPreviewDTO = z.infer<typeof examPreviewSchema>;
