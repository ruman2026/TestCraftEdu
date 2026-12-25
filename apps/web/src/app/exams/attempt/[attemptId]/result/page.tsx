import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ExamResultPageView } from '@/components/exam/exam-page-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';

// STU-07. The page holds no result data: the client fetches GET /api/attempts/{id}/result, which authorizes ownership.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.exams.result.title,
  robots: { index: false, follow: false },
};

export default async function ExamResultPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const p = z.object({ attemptId: z.uuid() }).safeParse(await params);
  if (!p.success) notFound();
  await requirePageAccess('practice.use', {
    nextPath: `/exams/attempt/${p.data.attemptId}/result`,
  });
  return <ExamResultPageView attemptId={p.data.attemptId} />;
}
