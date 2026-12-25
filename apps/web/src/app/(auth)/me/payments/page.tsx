import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { PaymentsView } from '@/components/student/payments-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadMyPayments } from '@/lib/payments/history';
import { STUDENT_ROUTES } from '@/lib/student-nav';

// STU-17 `/me/payments` (PRD I.3, I.4). Signed-in users only, and only their own payments (the loader's where clause is
// the owner check). Rendered on every request, never cached or indexed. Keyset paging through `?cursor=`.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.plans.history.title,
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ cursor?: string | string[] }> };

export default async function PaymentsPage({ searchParams }: Props) {
  const session = await requirePageAccess('payment.submit', { nextPath: STUDENT_ROUTES.payments });
  const raw = (await searchParams).cursor;
  const out = await loadMyPayments(
    getPrisma(),
    session.user,
    typeof raw === 'string' ? raw : undefined,
  );
  if (out.status !== 200) notFound();
  const more = out.body.nextCursor
    ? `${STUDENT_ROUTES.payments}?cursor=${encodeURIComponent(out.body.nextCursor)}`
    : null;
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.plans.history.title)}
      showBack
    >
      <PaymentsView data={out.body} moreHref={more} />
    </StudentShell>
  );
}
