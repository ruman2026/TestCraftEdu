import { z } from 'zod';
import { PUBLIC_CODE_PATTERN } from '@/dto/public/questions';
import { REPORT_CATEGORIES, REPORT_STATUSES } from '@/dto/student/reports';

// ADM-14 Reports queue (PRD J.8). Reporter identity is only "student or guest": no user id, email or name leaves the
// server. No answers either: the question is shown as an excerpt and a link to ADM-08, which is where staff see keys.

export const REPORT_GROUPS_PAGE_SIZE = 20;
/** Reports listed per question; the rest are counted. */
export const REPORTS_PER_GROUP = 10;
/** PRD J.8 / ADM-14: an open report is overdue after 48 hours. */
export const OVERDUE_HOURS = 48;

export const reportGroupSchema = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    excerpt: z.string(),
    questionStatus: z.string(),
    currentVersionNo: z.number().int().nullable(),
    total: z.number().int(),
    signedIn: z.number().int(),
    oldestAt: z.iso.datetime(),
    /** Whole hours the oldest live report has waited. */
    ageHours: z.number().int(),
    overdue: z.boolean(),
    reports: z.array(
      z
        .object({
          id: z.uuid(),
          category: z.enum(REPORT_CATEGORIES),
          status: z.enum(REPORT_STATUSES),
          comment: z.string().nullable(),
          reporter: z.enum(['student', 'guest']),
          versionNo: z.number().int(),
          createdAt: z.iso.datetime(),
        })
        .strict(),
    ),
  })
  .strict();
export type ReportGroupDTO = z.infer<typeof reportGroupSchema>;

export const reportGroupsSchema = z
  .object({
    groups: z.array(reportGroupSchema),
    nextCursor: z.string().nullable(),
    openCount: z.number().int(),
  })
  .strict();
export type ReportGroupsDTO = z.infer<typeof reportGroupsSchema>;

export const resolveInput = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    outcome: z.enum(['FIXED', 'REJECTED', 'DUPLICATE']),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine((v) => v.outcome === 'FIXED' || (v.note?.length ?? 0) > 0, {
    message: 'note_required',
    path: ['note'],
  });
export type ResolveInput = z.infer<typeof resolveInput>;

export const codeInput = z.object({ publicCode: z.string().regex(PUBLIC_CODE_PATTERN) }).strict();
