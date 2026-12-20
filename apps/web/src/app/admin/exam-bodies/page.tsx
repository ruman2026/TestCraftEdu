import { ExamBodiesView } from '@/components/admin/exam-bodies-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { loadExamBodies } from '@/lib/academic/loaders';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { signOutAction } from '../../(auth)/actions';
import {
  createExamBodyAction,
  examBodyImpactAction,
  setExamBodyStatusAction,
  updateExamBodyAction,
} from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function ExamBodiesPage() {
  const { user } = await requirePageAccess('academic.manage', { nextPath: '/admin/exam-bodies' });
  const prisma = getPrisma();
  const [me, bodies] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadExamBodies(prisma),
  ]);
  return (
    <ExamBodiesView
      t={getDict('bn')}
      lang="bn"
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      bodies={bodies}
      actions={{
        create: createExamBodyAction,
        update: updateExamBodyAction,
        setStatus: setExamBodyStatusAction,
        loadImpact: examBodyImpactAction,
      }}
      signOutAction={signOutAction}
    />
  );
}
