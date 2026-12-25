import { ReportsQueueView } from '@/components/admin/reports/reports-queue-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { can } from '@/lib/auth/authorize';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listReportGroups } from '@/lib/reports/queue';
import { signOutAction } from '../../(auth)/actions';
import { hideQuestionAction, markInReviewAction, resolveReportsAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/**
 * ADM-14 (P2-S5). Authorizes first (`report.handle`: Content Editor, Content Admin, Admin, Super Admin; a guest goes to
 * sign-in, a student gets the 403 page); a Content Editor with subject assignments only sees those subjects. Never cached
 * or indexed.
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const { user } = await requirePageAccess('report.handle', { nextPath: '/admin/reports' });
  const { cursor } = await searchParams;
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listReportGroups(prisma, user, {
      cursor: typeof cursor === 'string' && cursor.length <= 300 ? cursor : undefined,
    }),
  ]);
  if (out.status !== 200) throw new Error('reports_queue_unauthorized'); // unreachable: authorized above
  const data = out.body;
  return (
    <ReportsQueueView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={data.groups.length === 0 ? 'empty' : 'success'}
      data={data}
      moreHref={
        data.nextCursor ? `/admin/reports?cursor=${encodeURIComponent(data.nextCursor)}` : null
      }
      canHide={can(user, 'question.hide')}
      canOpen={can(user, 'question.edit')}
      actions={{
        markInReview: markInReviewAction,
        resolve: resolveReportsAction,
        hide: hideQuestionAction,
      }}
      signOutAction={signOutAction}
    />
  );
}
