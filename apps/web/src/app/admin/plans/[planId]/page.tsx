import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PlanEditorView } from '@/components/admin/payments/plan-editor-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { getPlan } from '@/lib/plans/admin';
import { signOutAction } from '../../../(auth)/actions';
import { actionlessActor } from '../actor';
import { savePlanAction } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-18. `/admin/plans/new` is the create form; any other segment must be a plan id (an unknown one is a plain 404). */
export default async function PlanEditorPage({ params }: { params: Promise<{ planId: string }> }) {
  const raw = (await params).planId;
  const creating = raw === 'new';
  const p = z.uuid().safeParse(raw);
  if (!creating && !p.success) notFound();
  const { user } = await requirePageAccess('plan.manage', { nextPath: `/admin/plans/${raw}` });
  const prisma = getPrisma();
  const me = await prisma.user.findUnique({
    where: { id: user.id },
    select: { displayName: true },
  });
  const plan = creating || !p.success ? null : await getPlan(prisma, actionlessActor(user), p.data);
  if (plan && !plan.ok) notFound();
  return (
    <PlanEditorView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      plan={plan?.ok ? plan.body : null}
      onSave={savePlanAction.bind(null, creating ? null : p.success ? p.data : null)}
      signOutAction={signOutAction}
    />
  );
}
