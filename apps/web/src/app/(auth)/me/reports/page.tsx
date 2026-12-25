import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { MyReportsView } from '@/components/student/my-reports-view';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listMyReports } from '@/lib/reports/mine';

// STU-13 `/me/reports` (PRD C.8). Signed-in students only: a guest is sent to sign-in (and back here) by
// requirePageAccess before any data is read. Per student: rendered on every request, never cached or indexed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.reports.title,
  robots: { index: false, follow: false },
};

export default async function MyReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const session = await requirePageAccess('practice.use', { nextPath: '/me/reports' });
  const { cursor } = await searchParams;
  const out = await listMyReports(getPrisma(), session.user, {
    cursor: typeof cursor === 'string' && cursor.length <= 200 ? cursor : undefined,
  });
  if (out.status !== 200) notFound();
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.reports.title)}>
      <MyReportsView
        data={out.body}
        nextHref={
          out.body.nextCursor
            ? `/me/reports?cursor=${encodeURIComponent(out.body.nextCursor)}`
            : null
        }
      />
    </StudentShell>
  );
}
