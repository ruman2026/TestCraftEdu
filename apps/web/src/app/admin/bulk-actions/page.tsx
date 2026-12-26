import { BulkActionsView } from '@/components/admin/bulk/bulk-actions-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { staffActor } from '@/lib/admin/action-support';
import { getPrisma } from '@/lib/db';
import { listRecentBulkActions } from '@/lib/questions/bulk';
import { signOutAction } from '../../(auth)/actions';
import { bulkUndoAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-13 (P2-S9a): the last 24 hours of bulk actions and their undo. `question.edit` before any data access. */
export default async function BulkActionsPage() {
  const actor = await staffActor('question.edit', '/admin/bulk-actions');
  const prisma = getPrisma();
  const now = new Date();
  const [me, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: actor.user.id }, select: { displayName: true } }),
    listRecentBulkActions(prisma, actor, { now }),
  ]);
  return (
    <BulkActionsView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: actor.user.roles }}
      nav={visibleNav(actor.user)}
      status={rows.length === 0 ? 'empty' : 'success'}
      rows={rows}
      now={now.toISOString()}
      onUndo={bulkUndoAction}
      signOutAction={signOutAction}
    />
  );
}
