import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { MeView } from '@/components/student/me-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadMe } from '@/lib/personal/dashboard';

// STU-09 `/me` (PRD C.10). Signed-in students only: a guest is sent to sign-in (and back here) by requirePageAccess
// before any data is read. Per student: rendered on every request, never cached or indexed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.me.title,
  robots: { index: false, follow: false },
};

export default async function MePage() {
  const session = await requirePageAccess('practice.use', { nextPath: '/me' });
  const out = await loadMe(getPrisma(), session.user);
  if (out.status !== 200) notFound();
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.me.title)}>
      <MeView data={out.body} />
    </StudentShell>
  );
}
