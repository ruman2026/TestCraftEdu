import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { ProgressView } from '@/components/student/me-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadSubjectProgress } from '@/lib/personal/dashboard';

// STU-10 `/me/progress/[subject]` (PRD C.10). Signed-in students only; an unknown subject is a 404.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.me.progressBack,
  robots: { index: false, follow: false },
};

const SLUG = /^[a-z0-9-]{1,64}$/;

export default async function ProgressPage({ params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  if (!SLUG.test(subject)) notFound();
  const session = await requirePageAccess('practice.use', { nextPath: `/me/progress/${subject}` });
  const out = await loadSubjectProgress(getPrisma(), session.user, subject);
  if (out.status !== 200) notFound();
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.me.progressBack)}>
      <ProgressView data={out.body} />
    </StudentShell>
  );
}
