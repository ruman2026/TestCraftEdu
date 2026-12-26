import { highestRole, uuidv7, writeAudit, type Prisma, type PrismaClient } from '@hsc/db';
import {
  createNoticeInput,
  noticeIdParam,
  noticeListQuery,
  noticeListSchema,
  noticeRowSchema,
  noticeTransitionInput,
  NOTICES_ADMIN_MAX_PAGE_SIZE,
  NOTICES_ADMIN_PAGE_SIZE,
  updateNoticeInput,
  type NoticeListDTO,
  type NoticeRowDTO,
} from '@/dto/admin/notices';
import type { ActorContext } from '../auth/actions';
import { authorize, type AuthUser } from '../auth/authorize';
import { DomainError } from '../auth/errors';
import { reauthorize } from '../auth/reauthorize';
import { decodePersonalCursor, encodePersonalCursor } from '../personal/rows';

// ADM-22 / OV-30: Admin and Super Admin author broadcast notices (`notice.manage`). A notice is visible to students while
// PUBLISHED and startsAt <= now < endsAt (`visibleNoticeWhere`). "Delete" is ARCHIVED, never a row delete: `NoticeRead`
// rows reference the notice (ON DELETE RESTRICT) and an archived notice keeps its history. Every write is audit-logged in
// its own transaction and re-checks the actor's role there (PRD I.6). The per-user USER audience is excluded everywhere.

export type NoticeFail =
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 400; code: 'BAD_REQUEST' | 'BAD_CURSOR' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 422; code: 'INVALID_WINDOW' | 'ARCHIVED' }
  | { status: 409; code: 'BAD_TRANSITION' };

const NOT_USER = { audience: { not: 'USER' } } as const satisfies Prisma.NoticeWhereInput;

const select = {
  id: true,
  title: true,
  body: true,
  audience: true,
  audienceHscYear: true,
  startsAt: true,
  endsAt: true,
  isPinned: true,
  status: true,
  createdAt: true,
} as const satisfies Prisma.NoticeSelect;
type Row = Prisma.NoticeGetPayload<{ select: typeof select }>;

function dto(n: Row, now: Date): NoticeRowDTO {
  return noticeRowSchema.parse({
    id: n.id,
    title: n.title,
    body: n.body,
    audience: n.audience,
    audienceHscYear: n.audienceHscYear,
    startsAt: n.startsAt.toISOString(),
    endsAt: n.endsAt?.toISOString() ?? null,
    isPinned: n.isPinned,
    status: n.status,
    live:
      n.status === 'PUBLISHED' &&
      n.startsAt.getTime() <= now.getTime() &&
      (n.endsAt === null || n.endsAt.getTime() > now.getTime()),
    createdAt: n.createdAt.toISOString(),
  });
}

function denied(user: AuthUser | null): NoticeFail | null {
  const d = authorize(user, 'notice.manage');
  if (d.ok && user) return null;
  return d.ok || d.reason === 'unauthenticated'
    ? { status: 401, code: 'LOGIN_REQUIRED' }
    : { status: 403, code: 'FORBIDDEN' };
}

export async function listAdminNotices(
  prisma: PrismaClient,
  user: AuthUser | null,
  rawQuery: unknown,
  now: Date = new Date(),
): Promise<{ status: 200; body: NoticeListDTO } | NoticeFail> {
  const f = denied(user);
  if (f) return f;
  const q = noticeListQuery.safeParse(rawQuery ?? {});
  if (!q.success) return { status: 400, code: 'BAD_REQUEST' };
  const cursor = q.data.cursor === undefined ? null : decodePersonalCursor(q.data.cursor);
  if (q.data.cursor !== undefined && !cursor) return { status: 400, code: 'BAD_CURSOR' };
  const limit = Math.min(q.data.limit ?? NOTICES_ADMIN_PAGE_SIZE, NOTICES_ADMIN_MAX_PAGE_SIZE);
  const and: Prisma.NoticeWhereInput[] = [NOT_USER];
  if (q.data.status) and.push({ status: q.data.status });
  if (cursor)
    and.push({
      OR: [
        { startsAt: { lt: new Date(cursor.t) } },
        { startsAt: new Date(cursor.t), id: { lt: cursor.id } },
      ],
    });
  const rows = await prisma.notice.findMany({
    where: { AND: and },
    orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select,
  });
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    status: 200,
    body: noticeListSchema.parse({
      items: page.map((n) => dto(n, now)),
      nextCursor:
        rows.length > limit && last
          ? encodePersonalCursor({ t: last.startsAt.toISOString(), id: last.id })
          : null,
    }),
  };
}

const forbidden = (e: unknown): NoticeFail | null =>
  e instanceof DomainError && e.code === 'FORBIDDEN' ? { status: 403, code: 'FORBIDDEN' } : null;

function window(startsAt: string | undefined, endsAt: string | null | undefined, now: Date) {
  const s = startsAt ? new Date(startsAt) : now;
  const e = endsAt ? new Date(endsAt) : null;
  return e !== null && e.getTime() <= s.getTime() ? null : { startsAt: s, endsAt: e };
}

export async function createNotice(
  prisma: PrismaClient,
  actor: ActorContext,
  raw: unknown,
  now: Date = new Date(),
): Promise<{ status: 201; body: NoticeRowDTO } | NoticeFail> {
  const f = denied(actor.user);
  if (f) return f;
  const input = createNoticeInput.safeParse(raw);
  if (!input.success) return { status: 400, code: 'BAD_REQUEST' };
  const i = input.data;
  const w = window(i.startsAt, i.endsAt, now);
  if (!w) return { status: 422, code: 'INVALID_WINDOW' };
  try {
    return await prisma.$transaction(async (tx) => {
      const me = await reauthorize(tx, actor.user.id, 'notice.manage');
      const row = await tx.notice.create({
        data: {
          id: uuidv7(),
          title: i.title,
          body: i.body,
          audience: i.audience,
          audienceHscYear: i.audience === 'HSC_YEAR' ? (i.audienceHscYear ?? null) : null,
          startsAt: w.startsAt,
          endsAt: w.endsAt,
          isPinned: i.isPinned ?? false,
          status: i.publish ? 'PUBLISHED' : 'DRAFT',
          createdById: me.id,
        },
        select,
      });
      await writeAudit(tx, {
        actorId: me.id,
        actorRole: highestRole(me.roles),
        action: 'notice.create',
        entityType: 'Notice',
        entityId: row.id,
        after: snapshot(row),
        ipHash: actor.ipHash,
      });
      return { status: 201 as const, body: dto(row, now) };
    });
  } catch (e) {
    const x = forbidden(e);
    if (x) return x;
    throw e;
  }
}

/** Edit a notice's content (title, body, audience, window, pin). An ARCHIVED notice is read-only until restored. */
export async function updateNotice(
  prisma: PrismaClient,
  actor: ActorContext,
  noticeId: string,
  raw: unknown,
  now: Date = new Date(),
): Promise<{ status: 200; body: NoticeRowDTO } | NoticeFail> {
  const f = denied(actor.user);
  if (f) return f;
  const id = noticeIdParam.safeParse({ id: noticeId });
  const input = updateNoticeInput.safeParse(raw);
  if (!id.success || !input.success) return { status: 400, code: 'BAD_REQUEST' };
  const i = input.data;
  try {
    return await prisma.$transaction(
      async (tx): Promise<{ status: 200; body: NoticeRowDTO } | NoticeFail> => {
        const me = await reauthorize(tx, actor.user.id, 'notice.manage');
        const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Notice" WHERE "id" = ${noticeId}::uuid AND "audience"::text <> 'USER' FOR UPDATE`;
        if (rows.length === 0) return { status: 404, code: 'NOT_FOUND' };
        const before = await tx.notice.findUniqueOrThrow({ where: { id: noticeId }, select });
        if (before.status === 'ARCHIVED') return { status: 422, code: 'ARCHIVED' };
        const w = window(
          i.startsAt ?? before.startsAt.toISOString(),
          i.endsAt === undefined ? (before.endsAt?.toISOString() ?? null) : i.endsAt,
          now,
        );
        if (!w) return { status: 422, code: 'INVALID_WINDOW' };
        const row = await tx.notice.update({
          where: { id: noticeId },
          data: {
            title: i.title,
            body: i.body,
            audience: i.audience,
            audienceHscYear: i.audience === 'HSC_YEAR' ? (i.audienceHscYear ?? null) : null,
            startsAt: w.startsAt,
            endsAt: w.endsAt,
            ...(i.isPinned === undefined ? {} : { isPinned: i.isPinned }),
          },
          select,
        });
        await writeAudit(tx, {
          actorId: me.id,
          actorRole: highestRole(me.roles),
          action: 'notice.update',
          entityType: 'Notice',
          entityId: noticeId,
          before: snapshot(before),
          after: snapshot(row),
          ipHash: actor.ipHash,
        });
        return { status: 200, body: dto(row, now) };
      },
    );
  } catch (e) {
    const x = forbidden(e);
    if (x) return x;
    throw e;
  }
}

const TRANSITIONS = {
  publish: { from: ['DRAFT'], to: 'PUBLISHED' },
  archive: { from: ['DRAFT', 'PUBLISHED'], to: 'ARCHIVED' },
  restore: { from: ['ARCHIVED'], to: 'DRAFT' },
} as const;

/** publish (DRAFT -> PUBLISHED), archive (the "delete": DRAFT|PUBLISHED -> ARCHIVED), restore (ARCHIVED -> DRAFT). */
export async function transitionNotice(
  prisma: PrismaClient,
  actor: ActorContext,
  noticeId: string,
  raw: unknown,
  now: Date = new Date(),
): Promise<{ status: 200; body: NoticeRowDTO } | NoticeFail> {
  const f = denied(actor.user);
  if (f) return f;
  const id = noticeIdParam.safeParse({ id: noticeId });
  const input = noticeTransitionInput.safeParse(raw);
  if (!id.success || !input.success) return { status: 400, code: 'BAD_REQUEST' };
  const rule = TRANSITIONS[input.data.action];
  try {
    return await prisma.$transaction(
      async (tx): Promise<{ status: 200; body: NoticeRowDTO } | NoticeFail> => {
        const me = await reauthorize(tx, actor.user.id, 'notice.manage');
        const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Notice" WHERE "id" = ${noticeId}::uuid AND "audience"::text <> 'USER' FOR UPDATE`;
        if (rows.length === 0) return { status: 404, code: 'NOT_FOUND' };
        const before = await tx.notice.findUniqueOrThrow({ where: { id: noticeId }, select });
        if (!(rule.from as readonly string[]).includes(before.status))
          return { status: 409, code: 'BAD_TRANSITION' };
        const row = await tx.notice.update({
          where: { id: noticeId },
          data: { status: rule.to },
          select,
        });
        await writeAudit(tx, {
          actorId: me.id,
          actorRole: highestRole(me.roles),
          action: `notice.${input.data.action}`,
          entityType: 'Notice',
          entityId: noticeId,
          before: { status: before.status },
          after: { status: row.status },
          ipHash: actor.ipHash,
        });
        return { status: 200, body: dto(row, now) };
      },
    );
  } catch (e) {
    const x = forbidden(e);
    if (x) return x;
    throw e;
  }
}

function snapshot(n: Row) {
  return {
    title: n.title,
    body: n.body,
    audience: n.audience,
    audienceHscYear: n.audienceHscYear,
    startsAt: n.startsAt.toISOString(),
    endsAt: n.endsAt?.toISOString() ?? null,
    isPinned: n.isPinned,
    status: n.status,
  };
}
