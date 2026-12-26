import { AuditView } from '@/components/admin/platform/audit-view';
import { auditQuery } from '@/dto/admin/audit';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { listAudit, listAuditActors } from '@/lib/admin/audit';
import { can } from '@/lib/auth/authorize';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { signOutAction } from '../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * ADM-26 (P2-S9b). Authorizes first (`audit.view`): a Content Admin may open it, but the service then restricts the list to
 * their own actions whatever the query says; Admin and Super Admin see everything. The CSV button is Super Admin only.
 */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('audit.view', {
    nextPath: '/admin/audit',
    resource: () => ({ scope: 'own' }),
  });
  const sp = await searchParams;
  const raw = {
    actor: first(sp['actor']) || undefined,
    entity: first(sp['entity']) || undefined,
    action: first(sp['action']) || undefined,
    from: first(sp['from']) || undefined,
    to: first(sp['to']) || undefined,
    cursor: first(sp['cursor']) || undefined,
  };
  const parsed = auditQuery.safeParse(raw);
  const query = parsed.success ? parsed.data : {};
  const prisma = getPrisma();
  const [me, out, actors] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listAudit(prisma, user, query),
    listAuditActors(prisma, user),
  ]);
  if (out.status !== 200) {
    if (out.code === 'BAD_CURSOR') throw new Error('audit_bad_cursor');
    throw new Error('audit_unauthorized'); // unreachable: authorized above
  }
  const keep = new URLSearchParams();
  for (const k of ['actor', 'entity', 'action', 'from', 'to'] as const)
    if (query[k]) keep.set(k, query[k] as string);
  const qs = keep.toString();
  return (
    <AuditView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={out.body.items.length === 0 ? 'empty' : 'success'}
      data={out.body}
      actors={actors}
      filters={{
        actor: query.actor,
        entity: query.entity,
        action: query.action,
        from: query.from,
        to: query.to,
      }}
      moreHref={
        out.body.nextCursor
          ? `/admin/audit?${qs}${qs ? '&' : ''}cursor=${encodeURIComponent(out.body.nextCursor)}`
          : null
      }
      exportHref={can(user, 'audit.export') ? `/api/admin/audit/export${qs ? `?${qs}` : ''}` : null}
      signOutAction={signOutAction}
    />
  );
}
