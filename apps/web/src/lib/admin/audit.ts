import { highestRole, writeAudit, type Prisma, type PrismaClient } from '@hsc/db';
import {
  AUDIT_EXPORT_MAX_ROWS,
  AUDIT_MAX_PAGE_SIZE,
  AUDIT_PAGE_SIZE,
  auditActorOptionSchema,
  auditListSchema,
  auditQuery,
  auditRowSchema,
  type AuditActorOption,
  type AuditListDTO,
  type AuditQuery,
  type AuditRowDTO,
} from '@/dto/admin/audit';
import type { ActorContext } from '../auth/actions';
import { authorize, can, type AuthUser } from '../auth/authorize';
import { DomainError } from '../auth/errors';
import { reauthorize } from '../auth/reauthorize';

// ADM-26 audit viewer and CSV export (PRD J.14, L.9, L.12). `audit.view` takes a scope: Content Admin may open the log for
// their OWN actions only; Admin and Super Admin see everything. The service, not the page, forces the scope, so a crafted
// `?actor=` can never widen it. The CSV export is `audit.export` (Super Admin). Neither selects `ipHash`.

export type AuditFail =
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 400; code: 'BAD_REQUEST' | 'BAD_CURSOR' };

const PUBLIC_CODE = /^Q[0-9A-HJKMNP-TV-Z]{6}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A Dhaka calendar day -> instant (UTC+6, no DST). */
const dhakaStart = (d: string) => new Date(`${d}T00:00:00+06:00`);
const dhakaEnd = (d: string) => new Date(dhakaStart(d).getTime() + 86_400_000);

function viewScope(user: AuthUser | null): { fail: AuditFail } | { scope: 'own' | 'all' } {
  // `scope: 'own'` is what a Content Admin is allowed; Admin and Super Admin pass with or without it.
  const d = authorize(user, 'audit.view', { scope: 'own' });
  if (!d.ok || !user)
    return {
      fail:
        d.ok || d.reason === 'unauthenticated'
          ? { status: 401, code: 'LOGIN_REQUIRED' }
          : { status: 403, code: 'FORBIDDEN' },
    };
  return { scope: user.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN') ? 'all' : 'own' };
}

/** The Prisma filter for a query as THIS viewer may see it; `null` = the filter can match nothing (unknown question). */
async function buildWhere(
  prisma: PrismaClient,
  user: AuthUser,
  scope: 'own' | 'all',
  q: AuditQuery,
): Promise<Prisma.AuditLogWhereInput | null> {
  const and: Prisma.AuditLogWhereInput[] = [];
  if (scope === 'own') and.push({ actorId: user.id });
  else if (q.actor) and.push({ actorId: q.actor });
  if (q.entity) {
    if (PUBLIC_CODE.test(q.entity.toUpperCase())) {
      const question = await prisma.question.findUnique({
        where: { publicCode: q.entity.toUpperCase() },
        select: { id: true },
      });
      if (!question) return null;
      and.push({ entityType: 'Question', entityId: question.id });
    } else if (UUID.test(q.entity)) {
      and.push({ entityId: q.entity.toLowerCase() });
    } else return null;
  }
  if (q.action) and.push({ action: { startsWith: q.action } });
  if (q.from) and.push({ createdAt: { gte: dhakaStart(q.from) } });
  if (q.to) and.push({ createdAt: { lt: dhakaEnd(q.to) } });
  return and.length ? { AND: and } : {};
}

const select = {
  id: true,
  actorId: true,
  actorRole: true,
  action: true,
  entityType: true,
  entityId: true,
  before: true,
  after: true,
  createdAt: true,
} as const satisfies Prisma.AuditLogSelect;
type Row = Prisma.AuditLogGetPayload<{ select: typeof select }>;

/** Actor names and question codes for one page, in two batched queries (no per-row lookups). */
async function decorate(prisma: PrismaClient, user: AuthUser, rows: Row[]): Promise<AuditRowDTO[]> {
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => x !== null))];
  const questionIds = [
    ...new Set(rows.filter((r) => r.entityType === 'Question').map((r) => r.entityId)),
  ].filter((id) => UUID.test(id));
  const [actors, questions] = await Promise.all([
    actorIds.length
      ? prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, displayName: true },
        })
      : [],
    questionIds.length
      ? prisma.question.findMany({
          where: { id: { in: questionIds } },
          select: { id: true, publicCode: true },
        })
      : [],
  ]);
  const name = new Map(actors.map((a) => [a.id, a.displayName]));
  const code = new Map(questions.map((x) => [x.id, x.publicCode]));
  const openUsers = can(user, 'user.view');
  const openQuestions = can(user, 'question.edit');
  return rows.map((r) => {
    const publicCode = r.entityType === 'Question' ? (code.get(r.entityId) ?? null) : null;
    const href =
      r.entityType === 'User' && openUsers && UUID.test(r.entityId)
        ? `/admin/users/${r.entityId}`
        : publicCode && openQuestions
          ? `/admin/questions/${publicCode}/edit`
          : null;
    return auditRowSchema.parse({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      actorId: r.actorId,
      actorName: r.actorId ? (name.get(r.actorId) ?? null) : null,
      actorRole: r.actorRole,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      entityCode: publicCode,
      entityHref: href,
      before: r.before ?? null,
      after: r.after ?? null,
    });
  });
}

export async function listAudit(
  prisma: PrismaClient,
  user: AuthUser | null,
  rawQuery: unknown,
): Promise<{ status: 200; body: AuditListDTO } | AuditFail> {
  const v = viewScope(user);
  if ('fail' in v) return v.fail;
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const q = auditQuery.safeParse(rawQuery ?? {});
  if (!q.success) return { status: 400, code: 'BAD_REQUEST' };
  if (q.data.cursor !== undefined && !UUID.test(q.data.cursor))
    return { status: 400, code: 'BAD_CURSOR' };
  const where = await buildWhere(prisma, user, v.scope, q.data);
  if (where === null)
    return {
      status: 200,
      body: auditListSchema.parse({ items: [], nextCursor: null, scope: v.scope }),
    };
  const limit = Math.min(q.data.limit ?? AUDIT_PAGE_SIZE, AUDIT_MAX_PAGE_SIZE);
  // UUIDv7 ids sort by creation time, so `id` is both the keyset and the chronological order (no extra index needed).
  const rows = await prisma.auditLog.findMany({
    where: q.data.cursor ? { AND: [where, { id: { lt: q.data.cursor.toLowerCase() } }] } : where,
    orderBy: { id: 'desc' },
    take: limit + 1,
    select,
  });
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    status: 200,
    body: auditListSchema.parse({
      items: await decorate(prisma, user, page),
      nextCursor: rows.length > limit && last ? last.id : null,
      scope: v.scope,
    }),
  };
}

/** The staff an Admin / Super Admin can filter by (everyone with a staff role; capped). Content Admin gets none. */
export async function listAuditActors(
  prisma: PrismaClient,
  user: AuthUser | null,
): Promise<AuditActorOption[]> {
  const v = viewScope(user);
  if ('fail' in v || v.scope === 'own') return [];
  const rows = await prisma.user.findMany({
    where: {
      roles: {
        some: { role: { in: ['CONTENT_EDITOR', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'] } },
      },
    },
    orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
    take: 200,
    select: { id: true, displayName: true, roles: { select: { role: true } } },
  });
  return rows.map((r) =>
    auditActorOptionSchema.parse({
      id: r.id,
      displayName: r.displayName,
      role: highestRole(r.roles.map((x) => x.role)) ?? 'STUDENT',
    }),
  );
}

// ───────── CSV export (Super Admin) ─────────

/**
 * One CSV cell. A cell that starts with `=`, `+`, `-`, `@`, tab or CR is prefixed with an apostrophe so a spreadsheet
 * never evaluates it as a formula (OWASP CSV injection); quotes are doubled and the cell is quoted when needed.
 */
export function csvCell(value: unknown): string {
  let s =
    value === null || value === undefined
      ? ''
      : typeof value === 'string'
        ? value
        : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const CSV_HEADER = [
  'createdAt',
  'actorName',
  'actorId',
  'actorRole',
  'action',
  'entityType',
  'entityId',
  'entityCode',
  'before',
  'after',
];

export const csvRow = (cells: readonly unknown[]): string => cells.map(csvCell).join(',') + '\r\n';

/**
 * Authorizes (`audit.export`, Super Admin) and records the export in the audit log BEFORE any data leaves, then returns
 * a generator of CSV text chunks: a UTF-8 BOM, the header, and rows in keyset batches of 500 up to
 * `AUDIT_EXPORT_MAX_ROWS`. Memory stays bounded however large the log is.
 */
export async function startAuditExport(
  prisma: PrismaClient,
  actor: ActorContext,
  rawQuery: unknown,
): Promise<{ status: 200; chunks: AsyncGenerator<string> } | AuditFail> {
  const d = authorize(actor.user, 'audit.export');
  if (!d.ok)
    return d.reason === 'unauthenticated'
      ? { status: 401, code: 'LOGIN_REQUIRED' }
      : { status: 403, code: 'FORBIDDEN' };
  const q = auditQuery.safeParse(rawQuery ?? {});
  if (!q.success) return { status: 400, code: 'BAD_REQUEST' };
  try {
    await prisma.$transaction(async (tx) => {
      const me = await reauthorize(tx, actor.user.id, 'audit.export');
      await writeAudit(tx, {
        actorId: me.id,
        actorRole: highestRole(me.roles),
        action: 'audit.export',
        entityType: 'AuditLog',
        entityId: 'csv',
        after: {
          filters: Object.fromEntries(
            Object.entries(q.data).filter(([k]) => k !== 'cursor' && k !== 'limit'),
          ),
          maxRows: AUDIT_EXPORT_MAX_ROWS,
        },
        ipHash: actor.ipHash,
      });
    });
  } catch (e) {
    if (e instanceof DomainError && e.code === 'FORBIDDEN')
      return { status: 403, code: 'FORBIDDEN' };
    throw e;
  }
  const where = await buildWhere(prisma, actor.user, 'all', q.data);
  async function* chunks(): AsyncGenerator<string> {
    yield '\uFEFF' + csvRow(CSV_HEADER);
    if (where === null) return;
    let cursor: string | undefined;
    let sent = 0;
    while (sent < AUDIT_EXPORT_MAX_ROWS) {
      const take = Math.min(500, AUDIT_EXPORT_MAX_ROWS - sent);
      const rows = await prisma.auditLog.findMany({
        where: cursor ? { AND: [where, { id: { lt: cursor } }] } : where,
        orderBy: { id: 'desc' },
        take,
        select,
      });
      if (rows.length === 0) return;
      const dtos = await decorate(prisma, actor.user, rows);
      let out = '';
      for (const r of dtos)
        out += csvRow([
          r.createdAt,
          r.actorName,
          r.actorId,
          r.actorRole,
          r.action,
          r.entityType,
          r.entityId,
          r.entityCode,
          r.before,
          r.after,
        ]);
      yield out;
      sent += rows.length;
      cursor = rows[rows.length - 1]?.id;
      if (rows.length < take) return;
    }
  }
  return { status: 200, chunks: chunks() };
}
