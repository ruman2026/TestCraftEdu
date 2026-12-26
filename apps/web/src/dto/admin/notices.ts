import { z } from 'zod';

// ADM-22 / OV-30 (PRD C.11, J). Admin and Super Admin broadcast notices. Limits mirror the database CHECKs of 0015:
// title 1..120, body 1..2000, HSC_YEAR <=> audienceHscYear, endsAt after startsAt. The per-user `USER` audience is the
// payment-decision channel (P2-S8b): it is never listed, created or edited here.

export const NOTICES_ADMIN_PAGE_SIZE = 25;
export const NOTICES_ADMIN_MAX_PAGE_SIZE = 100;

export const ADMIN_NOTICE_AUDIENCES = [
  'ALL',
  'STUDENTS',
  'TEACHERS',
  'PREMIUM',
  'HSC_YEAR',
] as const;
const audience = z.enum(ADMIN_NOTICE_AUDIENCES);
const noticeStatus = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);

export const noticeListQuery = z
  .object({
    status: noticeStatus.optional(),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(10_000).optional(),
  })
  .strict();
export type NoticeListQuery = z.infer<typeof noticeListQuery>;

export const noticeRowSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    body: z.string(),
    audience,
    audienceHscYear: z.number().int().nullable(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime().nullable(),
    isPinned: z.boolean(),
    status: noticeStatus,
    /** Published and inside its window right now (what students actually see). */
    live: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .strict();
export type NoticeRowDTO = z.infer<typeof noticeRowSchema>;

export const noticeListSchema = z
  .object({
    items: z.array(noticeRowSchema).max(NOTICES_ADMIN_MAX_PAGE_SIZE),
    nextCursor: z.string().max(200).nullable(),
  })
  .strict();
export type NoticeListDTO = z.infer<typeof noticeListSchema>;

const fields = {
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(2000),
  audience,
  audienceHscYear: z.number().int().min(2000).max(2100).nullable().optional(),
  startsAt: z.iso.datetime().optional(),
  endsAt: z.iso.datetime().nullable().optional(),
  isPinned: z.boolean().optional(),
};

function refine<T extends { audience: string; audienceHscYear?: number | null | undefined }>(
  v: T,
  ctx: z.RefinementCtx,
) {
  if ((v.audience === 'HSC_YEAR') !== (v.audienceHscYear != null))
    ctx.addIssue({ code: 'custom', path: ['audienceHscYear'], message: 'hsc-year' });
}

/** Create: saved as a draft unless `publish` is set (a draft is invisible to students). */
export const createNoticeInput = z
  .object({ ...fields, publish: z.boolean().optional() })
  .strict()
  .superRefine(refine);
export type CreateNoticeInput = z.infer<typeof createNoticeInput>;

export const updateNoticeInput = z.object(fields).strict().superRefine(refine);
export type UpdateNoticeInput = z.infer<typeof updateNoticeInput>;

export const noticeTransitionInput = z
  .object({ action: z.enum(['publish', 'archive', 'restore']) })
  .strict();
export const noticeIdParam = z.object({ id: z.uuid() }).strict();
