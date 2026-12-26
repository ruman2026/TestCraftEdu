import type { Prisma, PrismaClient, Role } from '@hsc/db';
import {
  ADMIN_USERS_MAX_PAGE_SIZE,
  ADMIN_USERS_PAGE_SIZE,
  userDetailSchema,
  userListQuery,
  userListSchema,
  userIdParam,
  userRowSchema,
  type UserDetailDTO,
  type UserListDTO,
} from '@/dto/admin/users';
import { authorize, can, type AuthUser } from '../auth/authorize';
import { parseUserAgent } from '../auth/user-agent';
import { decodePersonalCursor, encodePersonalCursor } from '../personal/rows';

// ADM-20 (list) and ADM-21 (detail), PRD C.1, L.9. `user.view`: Admin and Super Admin. The list shows a MASKED email and
// never a sender number or session token; the detail page shows the full email to those two roles only.

export type UserFail =
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 400; code: 'BAD_REQUEST' | 'BAD_CURSOR' }
  | { status: 404; code: 'NOT_FOUND' };

function denied(user: AuthUser | null): UserFail | null {
  const d = authorize(user, 'user.view');
  if (d.ok && user) return null;
  return d.ok || d.reason === 'unauthenticated'
    ? { status: 401, code: 'LOGIN_REQUIRED' }
    : { status: 403, code: 'FORBIDDEN' };
}

/**
 * `rafi@gmail.com` -> `ra•••@gmail.com` (PRD L.9). Safe for one- and two-character local parts (they keep at most one
 * character so the mask never reveals the whole address) and for a value with no `@`.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '•••';
  const local = email.slice(0, at);
  const keep = local.length <= 2 ? 1 : 2;
  return `${local.slice(0, keep)}•••${email.slice(at)}`;
}

/** What the search box may mean: part of an email or a name, or the exact 6-character reference code. */
export function userSearchWhere(q: string): Prisma.UserWhereInput {
  const t = q.trim();
  const or: Prisma.UserWhereInput[] = [
    { email: { contains: t, mode: 'insensitive' } },
    { displayName: { contains: t, mode: 'insensitive' } },
  ];
  if (/^[0-9A-Za-z]{6}$/.test(t)) or.push({ referenceCode: t.toUpperCase() });
  return { OR: or };
}

export async function listUsers(
  prisma: PrismaClient,
  viewer: AuthUser | null,
  rawQuery: unknown,
  now: Date = new Date(),
): Promise<{ status: 200; body: UserListDTO } | UserFail> {
  const f = denied(viewer);
  if (f) return f;
  const q = userListQuery.safeParse(rawQuery ?? {});
  if (!q.success) return { status: 400, code: 'BAD_REQUEST' };
  const cursor = q.data.cursor === undefined ? null : decodePersonalCursor(q.data.cursor);
  if (q.data.cursor !== undefined && !cursor) return { status: 400, code: 'BAD_CURSOR' };
  const limit = Math.min(q.data.limit ?? ADMIN_USERS_PAGE_SIZE, ADMIN_USERS_MAX_PAGE_SIZE);

  const and: Prisma.UserWhereInput[] = [];
  if (q.data.q) and.push(userSearchWhere(q.data.q));
  if (q.data.role) and.push({ roles: { some: { role: q.data.role } } });
  if (q.data.status) and.push({ status: q.data.status });
  if (cursor)
    and.push({
      OR: [
        { createdAt: { lt: new Date(cursor.t) } },
        { createdAt: new Date(cursor.t), id: { lt: cursor.id } },
      ],
    });
  const rows = await prisma.user.findMany({
    where: and.length ? { AND: and } : {},
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: {
      id: true,
      displayName: true,
      email: true,
      referenceCode: true,
      status: true,
      createdAt: true,
      roles: { select: { role: true } },
    },
  });
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];

  // One query for the whole page: the best (highest-rank) plan in effect now for each user.
  const plans = page.length
    ? await prisma.entitlement.findMany({
        where: {
          userId: { in: page.map((u) => u.id) },
          status: 'ACTIVE',
          startsAt: { lte: now },
          endsAt: { gt: now },
        },
        select: { userId: true, plan: { select: { rank: true, nameBn: true } } },
        take: ADMIN_USERS_MAX_PAGE_SIZE * 5,
      })
    : [];
  const best = new Map<string, { rank: number; nameBn: string }>();
  for (const e of plans) {
    const cur = best.get(e.userId);
    if (!cur || e.plan.rank > cur.rank) best.set(e.userId, e.plan);
  }
  return {
    status: 200,
    body: userListSchema.parse({
      items: page.map((u) =>
        userRowSchema.parse({
          id: u.id,
          displayName: u.displayName,
          emailMasked: maskEmail(u.email),
          referenceCode: u.referenceCode,
          roles: u.roles.map((r) => r.role),
          status: u.status,
          planNameBn: best.get(u.id)?.nameBn ?? null,
          createdAt: u.createdAt.toISOString(),
        }),
      ),
      nextCursor:
        rows.length > limit && last
          ? encodePersonalCursor({ t: last.createdAt.toISOString(), id: last.id })
          : null,
    }),
  };
}

const AUDIT_EXCERPT = 10;

export async function getUserDetail(
  prisma: PrismaClient,
  viewer: AuthUser | null,
  userId: string,
  now: Date = new Date(),
): Promise<{ status: 200; body: UserDetailDTO } | UserFail> {
  const f = denied(viewer);
  if (f || !viewer) return f ?? { status: 401, code: 'LOGIN_REQUIRED' };
  if (!userIdParam.safeParse({ userId }).success) return { status: 404, code: 'NOT_FOUND' };
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      displayName: true,
      email: true,
      emailVerified: true,
      status: true,
      referenceCode: true,
      hscYear: true,
      uiLanguage: true,
      createdAt: true,
      deleteRequestedAt: true,
      roles: {
        select: { role: true, createdAt: true, grantedBy: { select: { displayName: true } } },
        orderBy: { createdAt: 'asc' },
      },
      editorSubjects: {
        select: { subject: { select: { id: true, code: true, nameBn: true, nameEn: true } } },
      },
      entitlements: {
        orderBy: [{ endsAt: 'desc' }, { id: 'desc' }],
        take: 20,
        select: {
          id: true,
          source: true,
          status: true,
          startsAt: true,
          endsAt: true,
          plan: { select: { code: true, nameBn: true } },
        },
      },
      payments: {
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        take: 10,
        select: {
          id: true,
          status: true,
          amountBdtClaimed: true,
          submittedAt: true,
          plan: { select: { nameBn: true } },
        },
      },
      // Never `token`: a session id and device label are all the page needs.
      sessions: {
        where: { expiresAt: { gt: now } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 20,
        select: { id: true, userAgent: true, createdAt: true, expiresAt: true },
      },
    },
  });
  if (!u) return { status: 404, code: 'NOT_FOUND' };

  const roles: Role[] = u.roles.map((r) => r.role);
  const canAssign = can(viewer, 'role.assign', { targetUserId: u.id });
  const canGrant = can(viewer, 'payment.review');
  const targetIsSuperAdmin = roles.includes('SUPER_ADMIN');
  const canSuspend =
    can(viewer, 'user.suspend', { targetUserId: u.id }) &&
    u.status !== 'DELETED' &&
    // An active Super Admin is protected; a suspended one can still be restored.
    !(targetIsSuperAdmin && u.status === 'ACTIVE');

  // The audit excerpt: this account's own rows plus its entitlements' rows (grants and revokes name the entitlement).
  const entIds = (
    await prisma.entitlement.findMany({
      where: { userId: u.id },
      select: { id: true },
      take: 200,
    })
  ).map((e) => e.id);
  const auditRows = await prisma.auditLog.findMany({
    where: {
      OR: [
        { entityType: 'User', entityId: u.id },
        ...(entIds.length ? [{ entityType: 'Entitlement', entityId: { in: entIds } }] : []),
      ],
    },
    orderBy: { id: 'desc' },
    take: AUDIT_EXCERPT,
    select: { id: true, action: true, actorId: true, createdAt: true },
  });
  const actorIds = [
    ...new Set(auditRows.map((a) => a.actorId).filter((x): x is string => x !== null)),
  ];
  const actors = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, displayName: true },
      })
    : [];
  const actorName = new Map(actors.map((a) => [a.id, a.displayName]));

  const [subjectOptions, grantablePlans] = await Promise.all([
    canAssign
      ? prisma.subject.findMany({
          where: { status: 'ACTIVE' },
          orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }, { id: 'asc' }],
          take: 200,
          select: { id: true, code: true, nameBn: true, nameEn: true },
        })
      : [],
    canGrant
      ? prisma.plan.findMany({
          where: { isFree: false, status: { not: 'RETIRED' } },
          orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
          take: 50,
          select: { code: true, nameBn: true },
        })
      : [],
  ]);

  return {
    status: 200,
    body: userDetailSchema.parse({
      profile: {
        id: u.id,
        displayName: u.displayName,
        email: u.email,
        emailVerified: u.emailVerified,
        status: u.status,
        referenceCode: u.referenceCode,
        hscYear: u.hscYear,
        uiLanguage: u.uiLanguage,
        createdAt: u.createdAt.toISOString(),
        deleteRequestedAt: u.deleteRequestedAt?.toISOString() ?? null,
      },
      roles: u.roles.map((r) => ({
        role: r.role,
        grantedAt: r.createdAt.toISOString(),
        grantedByName: r.grantedBy?.displayName ?? null,
      })),
      editorSubjects: u.editorSubjects.map((e) => e.subject),
      entitlements: u.entitlements.map((e) => ({
        id: e.id,
        planCode: e.plan.code,
        planNameBn: e.plan.nameBn,
        source: e.source,
        status: e.status,
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt.toISOString(),
        inEffect: e.status === 'ACTIVE' && e.startsAt <= now && e.endsAt > now,
      })),
      payments: u.payments.map((p) => ({
        id: p.id,
        status: p.status,
        planNameBn: p.plan.nameBn,
        amountBdt: p.amountBdtClaimed,
        submittedAt: p.submittedAt.toISOString(),
      })),
      sessions: u.sessions.map((s) => {
        const ua = parseUserAgent(s.userAgent);
        return {
          id: s.id,
          device: `${ua.browser} · ${ua.os}`,
          createdAt: s.createdAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
        };
      }),
      audit: auditRows.map((a) => ({
        id: a.id,
        action: a.action,
        actorName: a.actorId ? (actorName.get(a.actorId) ?? null) : null,
        createdAt: a.createdAt.toISOString(),
      })),
      viewer: {
        isSelf: viewer.id === u.id,
        canAssignRoles: canAssign,
        canSuspend,
        canManageEntitlements: canGrant,
      },
      subjectOptions,
      grantablePlans,
    }),
  };
}
