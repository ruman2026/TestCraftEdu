import { NoticesView } from '@/components/admin/platform/notices-view';
import { noticeListQuery } from '@/dto/admin/notices';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listAdminNotices } from '@/lib/notices/admin';
import { signOutAction } from '../../(auth)/actions';
import { createNoticeAction, transitionNoticeAction, updateNoticeAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** ADM-22 (+ OV-30, P2-S9b). Authorizes first (`notice.manage`: Admin, Super Admin). */
export default async function NoticesAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('notice.manage', { nextPath: '/admin/notices' });
  const sp = await searchParams;
  const parsed = noticeListQuery.safeParse({
    status: first(sp['status']) || undefined,
    cursor: first(sp['cursor']) || undefined,
  });
  const query = parsed.success ? parsed.data : {};
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listAdminNotices(prisma, user, query),
  ]);
  if (out.status !== 200) {
    if (out.code === 'BAD_CURSOR') throw new Error('notices_bad_cursor');
    throw new Error('notices_unauthorized'); // unreachable: authorized above
  }
  return (
    <NoticesView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={out.body.items.length === 0 ? 'empty' : 'success'}
      data={out.body}
      statusFilter={query.status}
      moreHref={
        out.body.nextCursor
          ? `/admin/notices?${query.status ? `status=${query.status}&` : ''}cursor=${encodeURIComponent(out.body.nextCursor)}`
          : null
      }
      actions={{
        create: createNoticeAction,
        update: updateNoticeAction,
        transition: transitionNoticeAction as (
          id: string,
          action: 'publish' | 'archive' | 'restore',
        ) => ReturnType<typeof transitionNoticeAction>,
      }}
      signOutAction={signOutAction}
    />
  );
}
