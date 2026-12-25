import type { Metadata } from 'next';
import { ExamBuilderPageView } from '@/components/exam/exam-page-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadPracticeHub } from '@/lib/practice/hub';
import { notFound } from 'next/navigation';

// STU-04 `/exams/new`: signed-in students only. The subject/paper/chapter tree is the practice hub (names and counts).
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.exams.builder.title,
  robots: { index: false, follow: false },
};

export default async function NewExamPage() {
  const session = await requirePageAccess('practice.use', { nextPath: '/exams/new' });
  const hub = await loadPracticeHub(getPrisma(), session.user);
  if (!hub) notFound();
  return <ExamBuilderPageView hub={hub} />;
}
