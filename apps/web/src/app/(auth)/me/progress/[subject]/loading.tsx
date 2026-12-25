import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { ProgressView } from '@/components/student/me-views';

// K.8: the skeleton appears after 300 ms.
export default function Loading() {
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.me.progressBack)}>
      <ProgressView
        data={{ subject: { slug: '', nameBn: '' }, papers: [], answeredTotal: 0 }}
        preview={{ state: 'loading', delayMs: 300 }}
      />
    </StudentShell>
  );
}
