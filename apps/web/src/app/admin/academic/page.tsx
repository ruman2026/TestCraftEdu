import { AcademicView } from '@/components/admin/academic-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { loadAcademicTree, loadGroupOptions } from '@/lib/academic/loaders';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { signOutAction } from '../../(auth)/actions';
import {
  createNodeAction,
  nodeImpactAction,
  renameNodeAction,
  reorderNodesAction,
  setNodeStatusAction,
  updateNodeAction,
} from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function AcademicPage() {
  // Authorize before any data access (PRD L.10): guests -> /login?next=..., other roles -> 403 page.
  const { user } = await requirePageAccess('academic.manage', { nextPath: '/admin/academic' });
  const prisma = getPrisma();
  const [me, nodes, groupOptions] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadAcademicTree(prisma),
    loadGroupOptions(prisma),
  ]);
  return (
    <AcademicView
      t={getDict('bn')}
      lang="bn"
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={nodes.length === 0 ? 'empty' : 'success'}
      nodes={nodes}
      groupOptions={groupOptions}
      actions={{
        create: createNodeAction,
        update: updateNodeAction,
        rename: renameNodeAction,
        setStatus: setNodeStatusAction,
        reorder: reorderNodesAction,
        loadImpact: nodeImpactAction,
      }}
      signOutAction={signOutAction}
    />
  );
}
