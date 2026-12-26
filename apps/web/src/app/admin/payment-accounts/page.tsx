import { AccountsView } from '@/components/admin/payments/accounts-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listAccounts } from '@/lib/plans/admin';
import { signOutAction } from '../../(auth)/actions';
import { actionlessActor } from '../plans/actor';
import { createAccountAction, updateAccountAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-19 (+ OV-41). Authorizes first (`plan.manage`: Admin, Super Admin). */
export default async function PaymentAccountsPage() {
  const { user } = await requirePageAccess('plan.manage', { nextPath: '/admin/payment-accounts' });
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    listAccounts(prisma, actionlessActor(user)),
  ]);
  if (!out.ok) throw new Error('accounts_unauthorized'); // unreachable: authorized above
  return (
    <AccountsView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={out.body.items.length === 0 ? 'empty' : 'success'}
      data={out.body}
      onCreate={createAccountAction}
      onUpdate={updateAccountAction}
      signOutAction={signOutAction}
    />
  );
}
