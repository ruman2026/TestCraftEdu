import { StudentShell } from '@/components/layout/student-shell';
import { CheckoutScreen } from '@/components/student/checkout-views';
import { byLang, studentCopyByLang } from '@/components/student/copy';

// K.8: the skeleton appears after 300 ms.
export default function Loading() {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.plans.checkout.title)}
      showBack
    >
      <CheckoutScreen data={null} preview={{ state: 'loading', delayMs: 300 }} />
    </StudentShell>
  );
}
