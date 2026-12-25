import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { NoticesView } from '@/components/student/notices-view';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listNotices } from '@/lib/notices/notices';

// STU-14 `/me/notices` (PRD C.11). Signed-in only; the audience is decided on the server. Never cached or indexed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.notices.title,
  robots: { index: false, follow: false },
};

export default async function NoticesPage() {
  const session = await requirePageAccess('practice.use', { nextPath: '/me/notices' });
  const out = await listNotices(getPrisma(), session.user);
  if (out.status !== 200) notFound();
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.notices.title)}>
      <NoticesView data={out.body} />
    </StudentShell>
  );
}
