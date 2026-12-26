import { forbidden, notFound } from 'next/navigation';
import { QuestionEditorView } from '@/components/admin/editor/question-editor-view';
import { publicCodeParam } from '@/dto/admin/questions.schema';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { can } from '@/lib/auth/authorize';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadFilterOptions } from '@/lib/questions/admin-read';
import { loadEditor, loadSourceOptions } from '@/lib/questions/editor-read';
import { signOutAction } from '../../../../(auth)/actions';
import {
  appearanceAction,
  compareVersionsAction,
  familyAction,
  mappingAction,
  previewAction,
  restoreVersionAction,
  saveVersionAction,
  transitionAction,
  updateMetaAction,
} from '../../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/**
 * ADM-09 (P2-S9a). Authorizes before any data access (`question.edit`); a Content Editor outside the question's
 * subjects gets the 403 page. The payload carries answers, so the page is dynamic, `no-index` and staff only.
 * `?from=reports` (the ADM-14 "fix" link) lets the save close the question's open reports as Fixed.
 */
export default async function QuestionEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicCode: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { publicCode } = await params;
  const { user } = await requirePageAccess('question.edit', {
    nextPath: `/admin/questions/${encodeURIComponent(publicCode)}/edit`,
  });
  const code = publicCodeParam.safeParse(publicCode);
  if (!code.success) notFound();
  const from = (await searchParams).from;
  const fromReports =
    (Array.isArray(from) ? from[0] : from) === 'reports' && can(user, 'report.handle');

  const prisma = getPrisma();
  const loaded = await loadEditor(prisma, user, code.data);
  if (loaded.kind === 'not_found') notFound();
  if (loaded.kind === 'forbidden') forbidden();
  const dto = loaded.dto;

  const row = await prisma.question.findFirst({
    where: { publicCode: dto.publicCode, ownerTeacherId: null },
    select: { id: true },
  });
  if (!row) notFound();
  const [me, options, sources] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadFilterOptions(prisma, { topics: true }),
    loadSourceOptions(prisma, row.id, dto.type),
  ]);

  return (
    <QuestionEditorView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      dto={dto}
      options={options}
      sources={sources}
      fromReports={fromReports}
      canPublish={can(user, 'question.publish')}
      canManage={can(user, 'question.manage')}
      actions={{
        preview: previewAction,
        save: saveVersionAction,
        restore: restoreVersionAction,
        compare: compareVersionsAction,
        meta: updateMetaAction,
        transition: transitionAction,
        mapping: mappingAction,
        appearance: appearanceAction,
        family: familyAction,
      }}
      signOutAction={signOutAction}
    />
  );
}
