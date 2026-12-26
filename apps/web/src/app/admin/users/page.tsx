import { UsersListView } from '@/components/admin/platform/users-list-view';
import { userListQuery } from '@/dto/admin/users';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { listUsers } from '@/lib/admin/users';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { signOutAction } from '../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** ADM-20 (P2-S9b). Authorizes first (`user.view`: Admin, Super Admin). Emails are masked here; ADM-21 shows them in full. */
export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('user.view', { nextPath: '/admin/users' });
  const sp = await searchParams;
  const parsed = userListQuery.safeParse({
    q: first(sp['q'])?.trim() || undefined,
    role: first(sp['role']) || undefined,
    status: first(sp['status']) || undefined,
    cursor: first(sp['cursor']) || undefined,
  });
  // A hand-edited query string falls back to the unfiltered list instead of an error page.
  const query = parsed.success ? parsed.data : {};
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listUsers(prisma, user, query),
  ]);
  if (out.status !== 200) {
    if (out.code === 'BAD_CURSOR') throw new Error('users_bad_cursor');
    throw new Error('users_unauthorized'); // unreachable: authorized above
  }
  const keep = new URLSearchParams();
  for (const k of ['q', 'role', 'status'] as const) if (query[k]) keep.set(k, query[k] as string);
  return (
    <UsersListView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={out.body.items.length === 0 ? 'empty' : 'success'}
      data={out.body}
      filters={{ q: query.q, role: query.role, status: query.status }}
      moreHref={
        out.body.nextCursor
          ? `/admin/users?${keep.toString()}${keep.size ? '&' : ''}cursor=${encodeURIComponent(out.body.nextCursor)}`
          : null
      }
      signOutAction={signOutAction}
    />
  );
}
