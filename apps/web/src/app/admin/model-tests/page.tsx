import { ModelTestsListView } from '@/components/admin/model-tests/list-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listModelTests } from '@/lib/exams/model-tests';
import { signOutAction } from '../../(auth)/actions';
import { createModelTestAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/**
 * ADM-23 (P2-S6b). Authorizes first (`exam.manage`: Content Admin, Admin, Super Admin; a guest goes to sign-in, anyone
 * else gets the 403 page). Never cached or indexed.
 */
export default async function ModelTestsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const { user } = await requirePageAccess('exam.manage', { nextPath: '/admin/model-tests' });
  const { cursor } = await searchParams;
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listModelTests(prisma, user, {
      cursor: typeof cursor === 'string' && /^[0-9a-f-]{36}$/.test(cursor) ? cursor : undefined,
    }),
  ]);
  if (out.status !== 200) throw new Error('model_tests_unauthorized'); // unreachable: authorized above
  return (
    <ModelTestsListView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={out.body.items.length === 0 ? 'empty' : 'success'}
      data={out.body}
      moreHref={
        out.body.nextCursor
          ? `/admin/model-tests?cursor=${encodeURIComponent(out.body.nextCursor)}`
          : null
      }
      actions={{ create: createModelTestAction }}
      signOutAction={signOutAction}
    />
  );
}
