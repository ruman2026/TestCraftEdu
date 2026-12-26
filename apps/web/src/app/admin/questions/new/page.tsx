import { NewQuestionView } from '@/components/admin/editor/new-question-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadFilterOptions } from '@/lib/questions/admin-read';
import { signOutAction } from '../../../(auth)/actions';
import { createQuestionAction, previewAction } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-10 (P2-S9a). `question.edit` before any data access; creates a DRAFT only. `new` is not a public code. */
export default async function NewQuestionPage() {
  const { user } = await requirePageAccess('question.edit', { nextPath: '/admin/questions/new' });
  const prisma = getPrisma();
  const [me, options] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadFilterOptions(prisma, { topics: true }),
  ]);
  return (
    <NewQuestionView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      options={options}
      onPreview={previewAction}
      onCreate={createQuestionAction}
      signOutAction={signOutAction}
    />
  );
}
