import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { MyReportsView } from '@/components/student/my-reports-view';

// K.8: the skeleton matches the final layout and appears after 300 ms (DelayedSkeleton inside the view's loading state).
export default function Loading() {
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.reports.title)}>
      <MyReportsView
        data={{ items: [], nextCursor: null }}
        nextHref={null}
        preview={{ state: 'loading', delayMs: 300 }}
      />
    </StudentShell>
  );
}
