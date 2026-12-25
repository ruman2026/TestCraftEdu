import { z } from 'zod';

// STU-09 / STU-10 / STU-14 data (PRD C.10, C.11; P2-S7). Private to the signed-in student, rendered per request and
// never cached. Standard C.10 metrics only; nothing answer-bearing (counts and percentages, never keys or options).

const name = z.object({ slug: z.string(), nameBn: z.string() }).strict();
const pct = z.number().int().min(0).max(100);

/** C.10: a weak chapter is below 60% accuracy with at least 10 answers. */
export const WEAK_ACCURACY_BELOW = 60;
export const WEAK_MIN_ANSWERS = 10;
export const ME_WEAK_MAX = 5;
export const ME_EXAMS_MAX = 3;

export const weakChapterSchema = z
  .object({
    subject: name,
    paperNameBn: z.string(),
    chapterNameBn: z.string(),
    accuracy: pct,
    answers: z.number().int().min(WEAK_MIN_ANSWERS),
    /** The chapter practice page ("অনুশীলন করো"). */
    href: z.string().max(300),
  })
  .strict();
export type WeakChapter = z.infer<typeof weakChapterSchema>;

export const subjectBarSchema = z
  .object({
    slug: z.string(),
    nameBn: z.string(),
    total: z.number().int().min(0),
    answered: z.number().int().min(0),
    percent: pct,
  })
  .strict();

export const meExamSchema = z
  .object({
    attemptId: z.uuid(),
    title: z.string(),
    status: z.enum(['SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED_EMPTY', 'VOIDED']),
    /** null while a model test's results are held (G.9 #9), or when there is no score. */
    scoreTotal: z.number().nullable(),
    maxScore: z.number().nonnegative(),
    at: z.iso.datetime().nullable(),
  })
  .strict();

export const noticeLineSchema = z
  .object({ id: z.uuid(), title: z.string(), unread: z.boolean() })
  .strict();
export type NoticeLine = z.infer<typeof noticeLineSchema>;

export const meSchema = z
  .object({
    profile: z.object({ displayName: z.string(), hscYear: z.number().int().nullable() }).strict(),
    /** The effective plan (P2-S8a, PRD I.6): Free, or the paid plan and when it ends. */
    plan: z
      .object({
        code: z.string(),
        nameBn: z.string(),
        nameEn: z.string(),
        isFree: z.boolean(),
        endsAt: z.iso.datetime().nullable(),
      })
      .strict(),
    goal: z
      .object({
        answered: z.number().int().min(0),
        goal: z.number().int().min(10).max(200),
        met: z.boolean(),
      })
      .strict(),
    streak: z.object({ days: z.number().int().min(0), freezeAvailable: z.boolean() }).strict(),
    subjects: z.array(subjectBarSchema).max(30),
    weak: z.array(weakChapterSchema).max(ME_WEAK_MAX),
    exams: z.array(meExamSchema).max(ME_EXAMS_MAX),
    notice: noticeLineSchema.nullable(),
  })
  .strict();
export type MeDTO = z.infer<typeof meSchema>;

// ───────── STU-10 ─────────

export const progressChapterSchema = z
  .object({
    slug: z.string(),
    nameBn: z.string(),
    total: z.number().int().min(0),
    answered: z.number().int().min(0),
    percent: pct,
    answers: z.number().int().min(0),
    /** null until the student has answered at least one question here. */
    accuracy: pct.nullable(),
    weak: z.boolean(),
    href: z.string().max(300),
  })
  .strict();

export const progressSchema = z
  .object({
    subject: name,
    papers: z
      .array(
        z
          .object({
            slug: z.string(),
            nameBn: z.string(),
            chapters: z.array(progressChapterSchema).max(60),
          })
          .strict(),
      )
      .max(6),
    answeredTotal: z.number().int().min(0),
  })
  .strict();
export type ProgressDTO = z.infer<typeof progressSchema>;

// ───────── STU-14 ─────────

export const NOTICES_PAGE_SIZE = 30;

export const noticeRowSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    body: z.string(),
    pinned: z.boolean(),
    unread: z.boolean(),
    startsAt: z.iso.datetime(),
  })
  .strict();
export type NoticeRow = z.infer<typeof noticeRowSchema>;

export const noticeListSchema = z
  .object({
    items: z.array(noticeRowSchema).max(NOTICES_PAGE_SIZE),
    unread: z.number().int().min(0),
  })
  .strict();
export type NoticeListDTO = z.infer<typeof noticeListSchema>;

export const noticeReadSchema = z.object({ id: z.uuid(), read: z.literal(true) }).strict();
