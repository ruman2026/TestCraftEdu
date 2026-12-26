import type { Metadata } from 'next';
import { StudentShell } from '@/components/layout/student-shell';
import { CheckoutScreen } from '@/components/student/checkout-views';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadCheckout } from '@/lib/payments/checkout';
import { STUDENT_ROUTES } from '@/lib/student-nav';

// STU-16 `/premium/[planCode]` (PRD I.3). Signed-in students only: a guest is sent to sign-in (and back here) by
// requirePageAccess before any data is read. Per student (their reference code, their email state): rendered on every
// request, never cached or indexed. An unverified email opens the OV-13 sheet over the form.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.plans.checkout.title,
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ planCode: string }> };

export default async function CheckoutPage({ params }: Props) {
  const { planCode } = await params;
  const session = await requirePageAccess('payment.submit', {
    nextPath: STUDENT_ROUTES.premium(planCode),
  });
  const out = await loadCheckout(getPrisma(), session.user, planCode);
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.plans.checkout.title)}
      showBack
    >
      <CheckoutScreen
        data={out.status === 200 ? out.body : null}
        blocked={
          out.status === 409 && out.code !== 'PLAN_UNAVAILABLE'
            ? out.code === 'FIRST_TIME_ONLY'
              ? 'used'
              : 'pending'
            : null
        }
      />
    </StudentShell>
  );
}
