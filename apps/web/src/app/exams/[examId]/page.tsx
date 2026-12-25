import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ExamIntroPageView } from '@/components/exam/exam-page-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadExamIntro } from '@/lib/exams/intro';

// STU-05 `/exams/[examId]`: the student's own exam. Another student's exam id is a plain 404.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.exams.intro.title,
  robots: { index: false, follow: false },
};

export default async function ExamIntroPage({ params }: { params: Promise<{ examId: string }> }) {
  const p = z.object({ examId: z.uuid() }).safeParse(await params);
  if (!p.success) notFound();
  const session = await requirePageAccess('practice.use', { nextPath: `/exams/${p.data.examId}` });
  const out = await loadExamIntro(getPrisma(), session.user, p.data.examId);
  if (out.status !== 200) notFound();
  return <ExamIntroPageView intro={out.body} />;
}
