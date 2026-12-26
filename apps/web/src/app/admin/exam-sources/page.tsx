import { z } from 'zod';
import { ExamSourcesView } from '@/components/admin/sources/exam-sources-view';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { staffActor } from '@/lib/admin/action-support';
import { getPrisma } from '@/lib/db';
import { listExamSources } from '@/lib/questions/exam-source-admin';
import { loadSourceFilterOptions } from '@/lib/questions/exam-source-options';
import { signOutAction } from '../../(auth)/actions';
import {
  createSourceAction,
  createSourcesAction,
  previewSourcesAction,
  setSourceStatusAction,
  updateSourceAction,
} from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

const query = z.object({
  body: z.uuid().optional().catch(undefined),
  year: z.coerce.number().int().min(1900).max(2100).optional().catch(undefined),
  subject: z.uuid().optional().catch(undefined),
  paper: z.uuid().optional().catch(undefined),
  status: z.enum(['ACTIVE', 'ARCHIVED']).optional().catch(undefined),
  incomplete: z.enum(['1']).optional().catch(undefined),
  cursor: z.uuid().optional().catch(undefined),
});

/** ADM-11 (P2-S9a). `academic.manage` (Content Admin, Super Admin) before any data access. */
export default async function ExamSourcesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await staffActor('academic.manage', '/admin/exam-sources');
  const raw = await searchParams;
  const q = query.parse(
    Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])),
  );
  const prisma = getPrisma();
  const [me, list, options] = await Promise.all([
    prisma.user.findUnique({ where: { id: actor.user.id }, select: { displayName: true } }),
    listExamSources(prisma, actor, {
      ...(q.body ? { examBodyId: q.body } : {}),
      ...(q.year ? { examYear: q.year } : {}),
      ...(q.subject ? { subjectId: q.subject } : {}),
      ...(q.paper ? { paperId: q.paper } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.incomplete ? { incomplete: true } : {}),
      ...(q.cursor ? { cursor: q.cursor } : {}),
    }),
    loadSourceFilterOptions(prisma),
  ]);
  const items = list.ok ? list.items : [];
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v && k !== 'cursor') params.set(k, String(v));
  if (list.ok && list.nextCursor) params.set('cursor', list.nextCursor);

  return (
    <ExamSourcesView
      t={getDict('bn')}
      user={{ displayName: me?.displayName ?? '', roles: actor.user.roles }}
      nav={visibleNav(actor.user)}
      status={items.length === 0 ? 'empty' : 'success'}
      rows={items}
      filters={{
        ...(q.body ? { bodyId: q.body } : {}),
        ...(q.year ? { year: q.year } : {}),
        ...(q.subject ? { subjectId: q.subject } : {}),
        ...(q.paper ? { paperId: q.paper } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(q.incomplete ? { incomplete: true } : {}),
      }}
      options={options}
      moreHref={list.ok && list.nextCursor ? `/admin/exam-sources?${params.toString()}` : null}
      onPreview={previewSourcesAction}
      onCreate={createSourcesAction}
      onSetStatus={setSourceStatusAction}
      onCreateOne={createSourceAction}
      onUpdate={updateSourceAction}
      signOutAction={signOutAction}
    />
  );
}
