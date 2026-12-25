import { z } from 'zod';
import { PUBLIC_CODE_PATTERN } from '@/dto/public/questions';

// Mistake reports (PRD C.8, L.4): the submit contract and the "My reports" list (STU-13). Public codes only; the internal
// question id never reaches the browser. Nothing here carries an answer or an explanation.

export const REPORT_CATEGORIES = [
  'WRONG_ANSWER',
  'WRONG_EXPLANATION',
  'TYPO',
  'BROKEN_FORMULA_OR_IMAGE',
  'WRONG_CHAPTER',
  'DUPLICATE',
  'COPYRIGHT',
  'OTHER',
] as const;
export type ReportCategoryValue = (typeof REPORT_CATEGORIES)[number];

export const REPORT_STATUSES = ['OPEN', 'IN_REVIEW', 'FIXED', 'REJECTED', 'DUPLICATE'] as const;
export type ReportStatusValue = (typeof REPORT_STATUSES)[number];

/** PRD C.8: the optional comment is at most 500 characters. */
export const REPORT_COMMENT_MAX = 500;

export const reportInput = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    category: z.enum(REPORT_CATEGORIES),
    comment: z.string().max(REPORT_COMMENT_MAX).optional(),
  })
  .strict();
export type ReportInput = z.infer<typeof reportInput>;

/** `signedIn` tells the sheet which follow-up to show without it asking the session endpoint (one call per question otherwise). */
export const reportResultSchema = z
  .object({ ok: z.literal(true), merged: z.boolean(), signedIn: z.boolean() })
  .strict();
export type ReportResultDTO = z.infer<typeof reportResultSchema>;

export const reportThrottledSchema = z
  .object({ code: z.literal('RATE_LIMITED'), signedIn: z.boolean() })
  .strict();

export const MY_REPORTS_PAGE_SIZE = 20;

export const myReportRowSchema = z
  .object({
    id: z.uuid(),
    /** Null when the question is not public now (hidden, archived): no link and no excerpt. */
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN).nullable(),
    excerpt: z.string().nullable(),
    category: z.enum(REPORT_CATEGORIES),
    status: z.enum(REPORT_STATUSES),
    resolutionNote: z.string().nullable(),
    createdAt: z.iso.datetime(),
    resolvedAt: z.iso.datetime().nullable(),
  })
  .strict();
export type MyReportRow = z.infer<typeof myReportRowSchema>;

export const myReportsSchema = z
  .object({ items: z.array(myReportRowSchema), nextCursor: z.string().nullable() })
  .strict();
export type MyReportsDTO = z.infer<typeof myReportsSchema>;
