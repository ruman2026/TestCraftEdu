import { z } from 'zod';
import { PUBLIC_CODE_PATTERN } from '@/dto/public/questions';
import { noticeLineSchema } from './dashboard';

// Personal study DTOs (PRD C.6, C.7, C.10; P2-S4). Everything here is private to the signed-in student and travels
// only through no-store APIs (K.7): the public ISR pages never contain it. Strict, and nothing answer-bearing: a
// status is seen / correct / wrong, never the option the student chose or the key.

const code = z.string().regex(PUBLIC_CODE_PATTERN);

/** Max codes per status request: one PUB-06 / chapter page worth, bounded (L.3). */
export const STATUS_MAX_CODES = 100;

export const statusRequestSchema = z
  .object({ codes: z.array(code).min(1).max(STATUS_MAX_CODES) })
  .strict();

export const questionStatusSchema = z.enum(['unseen', 'correct', 'wrong']);
export type QuestionStatus = z.infer<typeof questionStatusSchema>;

export const statusResponseSchema = z
  .object({
    /** Only publicly visible questions appear; an unknown or hidden code is omitted, not reported. */
    items: z.record(
      code,
      z.object({ status: questionStatusSchema, bookmarked: z.boolean() }).strict(),
    ),
  })
  .strict();
export type StatusResponse = z.infer<typeof statusResponseSchema>;

/** `GET /api/me/status?codes=A,B,C` → codes, or null when malformed. */
export function parseStatusCodes(raw: string | null): string[] | null {
  if (!raw) return null;
  const r = statusRequestSchema.safeParse({ codes: raw.split(',') });
  return r.success ? [...new Set(r.data.codes)] : null;
}

// ───────── Home (PUB-01) strips ─────────

export const homeStripsSchema = z
  .object({
    /** "যেখান থেকে থেমেছিলে": the chapter of the last answered question; null before the first answer. */
    resume: z
      .object({
        href: z.string().max(300),
        subjectNameBn: z.string(),
        paperNameBn: z.string(),
        chapterNameBn: z.string(),
      })
      .strict()
      .nullable(),
    goal: z
      .object({
        answered: z.number().int().min(0),
        goal: z.number().int().min(10).max(200),
        met: z.boolean(),
      })
      .strict(),
    streak: z
      .object({
        days: z.number().int().min(0),
        freezeAvailable: z.boolean(),
      })
      .strict(),
    /** The newest active pinned notice for this student (PRD C.11), or null. */
    notice: noticeLineSchema.nullable().optional(),
  })
  .strict();
export type HomeStrips = z.infer<typeof homeStripsSchema>;

// ───────── Bookmarks ─────────

export const BOOKMARK_PAGE_SIZE = 20;

export const bookmarkLimitSchema = z
  .object({ limit: z.number().int().min(0).nullable(), count: z.number().int().min(0) })
  .strict();

export const bookmarkToggleSchema = z
  .object({
    bookmarked: z.boolean(),
    count: z.number().int().min(0),
    /** null = unlimited (Premium; not built yet). */
    limit: z.number().int().min(0).nullable(),
  })
  .strict();
export type BookmarkToggleDTO = z.infer<typeof bookmarkToggleSchema>;

const node = z.object({ slug: z.string(), nameBn: z.string() }).strict();

/** One row of STU-12 / STU-11: the current stem excerpt and where the question sits. No answer. */
export const personalQuestionRowSchema = z
  .object({
    publicCode: code,
    type: z.enum(['MCQ', 'CQ']),
    excerpt: z.string(),
    subject: node.nullable(),
    paper: node.extend({ isSingle: z.boolean() }).strict().nullable(),
    chapter: node.nullable(),
  })
  .strict();
export type PersonalQuestionRow = z.infer<typeof personalQuestionRowSchema>;

export const bookmarkRowSchema = personalQuestionRowSchema
  .extend({ bookmarkedAt: z.string() })
  .strict();

export const bookmarkListSchema = z
  .object({
    items: z.array(bookmarkRowSchema).max(BOOKMARK_PAGE_SIZE),
    nextCursor: z.string().nullable(),
    count: z.number().int().min(0),
    limit: z.number().int().min(0).nullable(),
    subjects: z.array(node.extend({ count: z.number().int().min(0) }).strict()).max(30),
  })
  .strict();
export type BookmarkListDTO = z.infer<typeof bookmarkListSchema>;

// ───────── My Mistakes ─────────

export const MISTAKE_PAGE_SIZE = 20;

export const mistakeRowSchema = personalQuestionRowSchema
  .extend({ wrongCount: z.number().int().min(1), lastWrongAt: z.string() })
  .strict();

export const mistakeListSchema = z
  .object({
    items: z.array(mistakeRowSchema).max(MISTAKE_PAGE_SIZE),
    nextCursor: z.string().nullable(),
    count: z.number().int().min(0),
    subjects: z.array(node.extend({ count: z.number().int().min(0) }).strict()).max(30),
  })
  .strict();
export type MistakeListDTO = z.infer<typeof mistakeListSchema>;

// ───────── Settings (STU-15) ─────────

export const settingsInputSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    /** Empty = not set. */
    hscYear: z.number().int().min(2000).max(2100).nullable(),
    dailyGoal: z.number().int().min(10).max(200),
    uiLanguage: z.enum(['BN', 'EN']),
  })
  .strict();
export type SettingsInput = z.infer<typeof settingsInputSchema>;
