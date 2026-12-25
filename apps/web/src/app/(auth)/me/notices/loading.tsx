import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { NoticesView } from '@/components/student/notices-view';

// K.8: the skeleton appears after 300 ms.
export default function Loading() {
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.notices.title)}>
      <NoticesView data={{ items: [], unread: 0 }} preview={{ state: 'loading', delayMs: 300 }} />
    </StudentShell>
  );
}
