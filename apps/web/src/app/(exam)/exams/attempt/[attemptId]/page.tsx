import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { LiveExamPageView } from '@/components/exam/live/page-view';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';

// STU-06 live runner. The (exam) group has its own chrome (no StudentShell). The page ships no question or answer data;
// the client loads the attempt from GET /api/attempts/{id}, which checks ownership and the device lease.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.exams.title,
  robots: { index: false, follow: false },
};

export default async function LiveExamPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const p = z.object({ attemptId: z.uuid() }).safeParse(await params);
  if (!p.success) notFound();
  await requirePageAccess('practice.use', { nextPath: `/exams/attempt/${p.data.attemptId}` });
  return <LiveExamPageView attemptId={p.data.attemptId} />;
}
