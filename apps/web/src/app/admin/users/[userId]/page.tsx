import { notFound } from 'next/navigation';
import { z } from 'zod';
import { UserDetailView } from '@/components/admin/platform/user-detail-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { getUserDetail } from '@/lib/admin/users';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { signOutAction } from '../../../(auth)/actions';
import {
  grantUserEntitlementAction,
  restoreUserAction,
  revokeUserEntitlementAction,
  suspendUserAction,
  updateUserAccessAction,
} from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-21 (+ OV-31, OV-32, OV-33). Authorizes first; an unknown id is a plain 404. The full email is only here. */
export default async function UserDetailPage({ params }: { params: Promise<{ userId: string }> }) {
  const p = z.object({ userId: z.uuid() }).safeParse(await params);
  if (!p.success) notFound();
  const id = p.data.userId;
  const { user } = await requirePageAccess('user.view', { nextPath: `/admin/users/${id}` });
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    getUserDetail(prisma, user, id),
  ]);
  if (out.status !== 200) notFound();
  const v = out.body.viewer;
  return (
    <UserDetailView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      data={out.body}
      actions={{
        ...(v.canSuspend
          ? {
              suspend: suspendUserAction.bind(null, id),
              restore: restoreUserAction.bind(null, id),
            }
          : {}),
        ...(v.canAssignRoles ? { access: updateUserAccessAction.bind(null, id) } : {}),
        ...(v.canManageEntitlements
          ? {
              grant: grantUserEntitlementAction.bind(null, id),
              revoke: revokeUserEntitlementAction.bind(null, id),
            }
          : {}),
      }}
      signOutAction={signOutAction}
    />
  );
}
