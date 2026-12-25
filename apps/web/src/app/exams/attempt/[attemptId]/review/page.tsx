import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ExamReviewPageView } from '@/components/exam/exam-page-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';

// STU-08. Answers arrive only from GET /api/attempts/{id}/review (own attempt, finished, released); this page holds none.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.exams.review.title,
  robots: { index: false, follow: false },
};

export default async function ExamReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ f?: string }>;
}) {
  const p = z.object({ attemptId: z.uuid() }).safeParse(await params);
  if (!p.success) notFound();
  await requirePageAccess('practice.use', {
    nextPath: `/exams/attempt/${p.data.attemptId}/review`,
  });
  const f = (await searchParams).f;
  return (
    <ExamReviewPageView
      attemptId={p.data.attemptId}
      filter={f === 'wrong' ? 'wrong' : f === 'unanswered' ? 'unanswered' : 'all'}
    />
  );
}
