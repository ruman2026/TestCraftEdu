import { z } from 'zod';

// STU-01 `/practice` (PRD C.2, B.2 P2-S2): subject → paper → chapter picker with published counts, and, for a
// signed-in student, how much of each chapter they have practised. No question content at all; strict, so nothing
// else can ride along into the client screen.

const count = z.number().int().min(0);
/** 0…100, whole percent; null for guests (no progress is kept for them). */
const completion = z.number().int().min(0).max(100).nullable();

export const practiceHubChapterSchema = z
  .object({
    slug: z.string(),
    chapterNo: z.number().int(),
    nameBn: z.string(),
    questionCount: count,
    completion,
  })
  .strict();

export const practiceHubPaperSchema = z
  .object({
    slug: z.string(),
    nameBn: z.string(),
    isSingle: z.boolean(),
    chapters: z.array(practiceHubChapterSchema).max(60),
  })
  .strict();

export const practiceHubSubjectSchema = z
  .object({
    slug: z.string(),
    nameBn: z.string(),
    questionCount: count,
    completion,
    papers: z.array(practiceHubPaperSchema).max(10),
  })
  .strict();

export const practiceHubSchema = z
  .object({
    signedIn: z.boolean(),
    subjects: z.array(practiceHubSubjectSchema).max(100),
  })
  .strict();

export type PracticeHubDTO = z.infer<typeof practiceHubSchema>;
export type PracticeHubSubject = z.infer<typeof practiceHubSubjectSchema>;

/** Whole percent of `done` out of `total`, never above 100 (a question may be practised, then unpublished). */
export function percent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.floor((done * 100) / total));
}
