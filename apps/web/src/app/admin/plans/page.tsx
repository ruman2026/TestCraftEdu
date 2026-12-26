import { PlansListView } from '@/components/admin/payments/plans-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { actionlessActor } from './actor';
import { listPlans } from '@/lib/plans/admin';
import { signOutAction } from '../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-17 (P2-S8b). Authorizes first (`plan.manage`: Admin, Super Admin). */
export default async function PlansPage() {
  const { user } = await requirePageAccess('plan.manage', { nextPath: '/admin/plans' });
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listPlans(prisma, actionlessActor(user)),
  ]);
  if (!out.ok) throw new Error('plans_unauthorized'); // unreachable: authorized above
  return (
    <PlansListView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      data={out.body}
      signOutAction={signOutAction}
    />
  );
}
