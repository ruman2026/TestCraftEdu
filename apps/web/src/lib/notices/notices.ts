import type { PrismaClient, Prisma } from '@hsc/db';
import {
  NOTICES_PAGE_SIZE,
  noticeListSchema,
  noticeLineSchema,
  noticeReadSchema,
  type NoticeLine,
  type NoticeListDTO,
} from '@/dto/student/dashboard';
import { authorize, type AuthUser } from '../auth/authorize';
import { getEffectivePlanCached, isPremium } from '../plans/effective';

// Notices for a signed-in user (PRD C.11; STU-14, the Home / STU-09 one-liner). A notice is active while PUBLISHED and
// startsAt <= now < endsAt. The audience is decided here, on the server: ALL; STUDENTS for students; TEACHERS for
// teachers; HSC_YEAR for users whose profile year matches; PREMIUM for students whose effective plan is not Free (P2-S8a, from the
// 60 s display cache: a notice audience is not a security boundary). Read state
// is per user and written idempotently. Authoring is ADM-22 (P2-S9).

type Fail = { status: 401 | 403 | 404; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' | 'NOT_FOUND' };

function denied(user: AuthUser | null): Fail | null {
  const d = authorize(user, 'practice.use');
  if (d.ok && user) return null;
  return d.ok || d.reason === 'unauthenticated'
    ? { status: 401, code: 'LOGIN_REQUIRED' }
    : { status: 403, code: 'FORBIDDEN' };
}

/** The where clause for "an active notice this user may see". */
export function visibleNoticeWhere(
  user: AuthUser,
  hscYear: number | null,
  now: Date,
  premium = false,
): Prisma.NoticeWhereInput {
  const audience: Prisma.NoticeWhereInput[] = [
    { audience: 'ALL' },
    { audience: 'USER', audienceUserId: user.id }, // addressed to this user only (P2-S8b payment decisions)
  ];
  if (user.roles.includes('STUDENT')) audience.push({ audience: 'STUDENTS' });
  if (user.roles.includes('TEACHER')) audience.push({ audience: 'TEACHERS' });
  if (premium) audience.push({ audience: 'PREMIUM' });
  if (hscYear !== null) audience.push({ audience: 'HSC_YEAR', audienceHscYear: hscYear });
  return {
    status: 'PUBLISHED',
    startsAt: { lte: now },
    AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, { OR: audience }],
  };
}

const ORDER = [{ isPinned: 'desc' }, { startsAt: 'desc' }, { id: 'desc' }] as const;

async function yearOf(prisma: PrismaClient, userId: string): Promise<number | null> {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { hscYear: true } });
  return me?.hscYear ?? null;
}

/** Everything the audience match needs about this user, resolved once per request. */
async function visibleFor(prisma: PrismaClient, user: AuthUser, now: Date) {
  const [year, plan] = await Promise.all([
    yearOf(prisma, user.id),
    getEffectivePlanCached(prisma, user.id, now),
  ]);
  return visibleNoticeWhere(user, year, now, isPremium(plan));
}

/** The newest active pinned notice, for the Home and STU-09 one-liner. null when there is none. */
export async function latestPinnedNotice(
  prisma: PrismaClient,
  user: AuthUser,
  now: Date = new Date(),
): Promise<NoticeLine | null> {
  const n = await prisma.notice.findFirst({
    where: { ...(await visibleFor(prisma, user, now)), isPinned: true },
    orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      title: true,
      reads: { where: { userId: user.id }, select: { userId: true } },
    },
  });
  return n
    ? noticeLineSchema.parse({ id: n.id, title: n.title, unread: n.reads.length === 0 })
    : null;
}

export type ListOutcome = { status: 200; body: NoticeListDTO } | Fail;

/** STU-14: pinned first, then newest; at most one page (the active set is small). */
export async function listNotices(
  prisma: PrismaClient,
  user: AuthUser | null,
  now: Date = new Date(),
): Promise<ListOutcome> {
  const f = denied(user);
  if (f || !user) return f ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const where = await visibleFor(prisma, user, now);
  const [rows, unread] = await Promise.all([
    prisma.notice.findMany({
      where,
      orderBy: [...ORDER],
      take: NOTICES_PAGE_SIZE,
      select: {
        id: true,
        title: true,
        body: true,
        isPinned: true,
        startsAt: true,
        reads: { where: { userId: user.id }, select: { userId: true } },
      },
    }),
    prisma.notice.count({ where: { ...where, reads: { none: { userId: user.id } } } }),
  ]);
  return {
    status: 200,
    body: noticeListSchema.parse({
      unread,
      items: rows.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        pinned: n.isPinned,
        unread: n.reads.length === 0,
        startsAt: n.startsAt.toISOString(),
      })),
    }),
  };
}

export type ReadOutcome = { status: 200; body: { id: string; read: true } } | Fail;

/** Mark one notice read. Idempotent (the first readAt is kept); a notice the user cannot see is 404, not 403. */
export async function markNoticeRead(
  prisma: PrismaClient,
  user: AuthUser | null,
  noticeId: string,
  now: Date = new Date(),
): Promise<ReadOutcome> {
  const f = denied(user);
  if (f || !user) return f ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const visible = await prisma.notice.findFirst({
    where: { id: noticeId, ...(await visibleFor(prisma, user, now)) },
    select: { id: true },
  });
  if (!visible) return { status: 404, code: 'NOT_FOUND' };
  await prisma.noticeRead.createMany({
    data: [{ userId: user.id, noticeId, readAt: now }],
    skipDuplicates: true,
  });
  return { status: 200, body: noticeReadSchema.parse({ id: noticeId, read: true }) };
}
