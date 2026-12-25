import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { MeView } from '@/components/student/me-views';

// K.8: the skeleton appears after 300 ms. The data is an empty placeholder the skeleton never shows: no student data
// and no preview mocks go into a real route.
export default function Loading() {
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.me.title)}>
      <MeView
        data={{
          profile: { displayName: '', hscYear: null },
          plan: { code: 'STUDENT_FREE', nameBn: 'ফ্রি', nameEn: 'Free', isFree: true, endsAt: null },
          goal: { answered: 0, goal: 30, met: false },
          streak: { days: 0, freezeAvailable: true },
          subjects: [],
          weak: [],
          exams: [],
          notice: null,
        }}
        preview={{ state: 'loading', delayMs: 300 }}
      />
    </StudentShell>
  );
}
