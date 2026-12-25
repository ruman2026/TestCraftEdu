import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ModelTestEditorView } from '@/components/admin/model-tests/editor-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadModelTestEditor, loadPickerFilters } from '@/lib/exams/model-tests';
import { signOutAction } from '../../../(auth)/actions';
import {
  addQuestionsAction,
  archiveModelTestAction,
  closeModelTestAction,
  moveQuestionAction,
  publishModelTestAction,
  removeQuestionAction,
  searchPickerAction,
  updateModelTestAction,
} from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** ADM-24 editor (+ OV-42 picker, OV-43 publish). Authorizes first; an unknown or non-model-test id is a plain 404. */
export default async function ModelTestEditorPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const p = z.object({ examId: z.uuid() }).safeParse(await params);
  if (!p.success) notFound();
  const { user } = await requirePageAccess('exam.manage', {
    nextPath: `/admin/model-tests/${p.data.examId}`,
  });
  const prisma = getPrisma();
  const [me, out, filters] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadModelTestEditor(prisma, user, p.data.examId),
    loadPickerFilters(prisma, user),
  ]);
  if (out.status !== 200 || !filters) notFound();
  return (
    <ModelTestEditorView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      data={out.body}
      filters={filters}
      actions={{
        update: updateModelTestAction,
        add: addQuestionsAction,
        remove: removeQuestionAction,
        move: moveQuestionAction,
        publish: publishModelTestAction,
        close: closeModelTestAction,
        archive: archiveModelTestAction,
        search: searchPickerAction,
      }}
      signOutAction={signOutAction}
    />
  );
}
