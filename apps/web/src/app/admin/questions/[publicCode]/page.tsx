import { notFound } from 'next/navigation';
import { QuestionPreviewView } from '@/components/admin/questions/question-preview-view';
import { publicCodeParam, versionParam } from '@/dto/admin/questions.schema';
import { getDict } from '@/i18n';
import { visibleNav } from '@/lib/admin-nav';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadQuestionPreview } from '@/lib/questions/admin-read';
import { signOutAction } from '../../../(auth)/actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/**
 * ADM-08 (P1-S8). Authorizes before touching the database. Admin-only: the DTO carries answers, so the page is
 * `no-index`, dynamic and never reachable by a student. `new` (ADM-10, Phase 2) is not a public code: it 404s.
 */
export default async function QuestionPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicCode: string }>;
  searchParams: Promise<{ v?: string | string[] }>;
}) {
  const { publicCode } = await params;
  const { user } = await requirePageAccess('question.edit', {
    nextPath: `/admin/questions/${encodeURIComponent(publicCode)}`,
  });
  const code = publicCodeParam.safeParse(publicCode);
  if (!code.success) notFound();
  const prisma = getPrisma();
  const [me, question] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true } }),
    loadQuestionPreview(prisma, code.data, {
      versionNo: versionParam.parse((await searchParams).v),
    }),
  ]);
  if (!question) notFound();

  return (
    <QuestionPreviewView
      t={getDict('bn')}
      lang="bn"
      user={{ displayName: me?.displayName ?? '', roles: user.roles }}
      nav={visibleNav(user)}
      status="success"
      question={question}
      signOutAction={signOutAction}
    />
  );
}
