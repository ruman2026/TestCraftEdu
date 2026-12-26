import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PaymentDetailView } from '@/components/admin/payments/detail-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { getPaymentDetail } from '@/lib/payments/admin-queries';
import { signOutAction } from '../../../(auth)/actions';
import {
  approvePaymentAction,
  editPaymentAction,
  grantEntitlementAction,
  rejectPaymentAction,
  reopenPaymentAction,
  reversePaymentAction,
  revokeEntitlementAction,
} from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-16 (+ OV-33, OV-36..OV-40). Authorizes first; an unknown id is a plain 404. The full sender number is only here (PRD I.10). */
export default async function PaymentDetailPage({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  const p = z.object({ paymentId: z.uuid() }).safeParse(await params);
  if (!p.success) notFound();
  const id = p.data.paymentId;
  const { user } = await requirePageAccess('payment.review', { nextPath: `/admin/payments/${id}` });
  const prisma = getPrisma();
  const [me, out] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    getPaymentDetail(prisma, user, id),
  ]);
  if (out.status !== 200) notFound();
  const d = out.body;
  return (
    <PaymentDetailView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      data={d}
      actions={{
        approve: approvePaymentAction.bind(null, id),
        reject: rejectPaymentAction.bind(null, id),
        edit: editPaymentAction.bind(null, id),
        reopen: reopenPaymentAction.bind(null, id),
        reverse: reversePaymentAction.bind(null, id),
        grant: grantEntitlementAction.bind(null, id, d.user.id),
        ...(d.entitlement
          ? { revoke: revokeEntitlementAction.bind(null, id, d.entitlement.id) }
          : {}),
      }}
      signOutAction={signOutAction}
    />
  );
}
