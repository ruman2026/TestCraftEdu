import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { PaymentsView } from '@/components/student/payments-views';

// K.8: the skeleton appears after 300 ms.
export default function Loading() {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.plans.history.title)}
      showBack
    >
      <PaymentsView
        data={{ items: [], nextCursor: null }}
        preview={{ state: 'loading', delayMs: 300 }}
      />
    </StudentShell>
  );
}
