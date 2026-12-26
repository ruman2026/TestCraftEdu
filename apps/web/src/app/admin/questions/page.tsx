import { QuestionListView } from '@/components/admin/questions/question-list-view';
import { questionListQuerySchema } from '@/dto/admin/questions.schema';
import type { QuestionListFilters } from '@/dto/admin/questions';
import { bulkRunAction } from '@/app/admin/bulk-actions/actions';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { can } from '@/lib/auth/authorize';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadFilterOptions, loadQuestionList } from '@/lib/questions/admin-read';
import { listScopeSubjectIds } from '@/lib/questions/scope';
import { signOutAction } from '../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/**
 * ADM-07 (P1-S8, P2-S9a). Authorizes first (`question.view`); staff who cannot edit (the payments Admin) get it
 * read-only. A Content Editor only sees their assigned subjects plus unmapped questions (PRD C.0). Never cached.
 */
export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requirePageAccess('question.view', { nextPath: '/admin/questions' });
  const raw = await searchParams;
  const q = questionListQuerySchema.parse(
    Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])),
  );
  const filters: QuestionListFilters = {
    ...(q.subject ? { subject: q.subject } : {}),
    ...(q.paper ? { paperId: q.paper } : {}),
    ...(q.chapter ? { chapterId: q.chapter } : {}),
    ...(q.needs ? { needsChapter: true } : {}),
    ...(q.triage ? { triage: q.triage } : {}),
    ...(q.type ? { type: q.type } : {}),
    ...(q.topic ? { topicId: q.topic } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.examonly ? { examOnly: q.examonly === '1' } : {}),
    ...(q.rights ? { rights: q.rights } : {}),
  };
  const prisma = getPrisma();
  // The scope comes from the signed-in user, never the URL; it is not part of the filters the form shows.
  const scopeSubjectIds = listScopeSubjectIds(user);
  const [me, page, options] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadQuestionList(
      prisma,
      { ...filters, ...(scopeSubjectIds ? { scopeSubjectIds } : {}) },
      { cursor: q.cursor },
    ),
    loadFilterOptions(prisma, { topics: can(user, 'question.edit') }),
  ]);

  // The cursor link keeps every active filter.
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v && k !== 'cursor') params.set(k, String(v));
  if (page.nextCursor) params.set('cursor', page.nextCursor);

  return (
    <QuestionListView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status={page.items.length === 0 ? 'empty' : 'success'}
      items={page.items}
      filters={filters}
      options={options}
      moreHref={page.nextCursor ? `/admin/questions?${params.toString()}` : null}
      readOnly={!can(user, 'question.edit')}
      canPublish={can(user, 'question.publish')}
      onBulkRun={bulkRunAction}
      signOutAction={signOutAction}
    />
  );
}
