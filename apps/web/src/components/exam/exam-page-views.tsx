import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import type { ExamIntroDTO } from '@/dto/exam/intro';
import type { HubDTO } from '@/dto/exam/hub';
import { examIntroSchema } from '@/dto/exam/intro';
import type { PracticeHubDTO } from '@/dto/student/practice-hub';
import { practiceHubSchema } from '@/dto/student/practice-hub';
import { ExamBuilderScreen } from './builder-screen';
import { ExamsHubScreen } from './hub-screen';
import { ExamIntroScreen } from './intro-screen';
import { ExamResultScreen } from './result-screen';
import { ExamReviewScreen } from './review-screen';

// The element trees of STU-03…STU-08, shared by the routes and the preview gallery (so a test renders what a page
// sends). The live runner (STU-06) is deliberately NOT inside StudentShell: no bottom nav, search or language toggle.

const title = byLang((t) => t.student.exams.title);

export function ExamsHubPageView({
  signedIn,
  preview,
}: {
  signedIn: boolean;
  preview?: HubDTO | 'loading' | 'error';
}) {
  return (
    <StudentShell copy={studentCopyByLang()} title={title}>
      <ExamsHubScreen signedIn={signedIn} preview={preview} />
    </StudentShell>
  );
}

export function ExamBuilderPageView({
  hub,
  previewState,
}: {
  hub: PracticeHubDTO;
  previewState?: { sheet?: boolean; subject?: string };
}) {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.exams.builder.title)}
      showBack
    >
      <ExamBuilderScreen hub={practiceHubSchema.parse(hub)} previewState={previewState} />
    </StudentShell>
  );
}

export function ExamIntroPageView({ intro }: { intro: ExamIntroDTO }) {
  return (
    <StudentShell copy={studentCopyByLang()} title={title} showBack>
      <ExamIntroScreen intro={examIntroSchema.parse(intro)} />
    </StudentShell>
  );
}

export function ExamResultPageView({
  attemptId,
  preview,
}: {
  attemptId: string;
  preview?: Parameters<typeof ExamResultScreen>[0]['preview'];
}) {
  return (
    <StudentShell copy={studentCopyByLang()} title={byLang((t) => t.student.exams.result.title)}>
      <ExamResultScreen attemptId={attemptId} preview={preview} />
    </StudentShell>
  );
}

export function ExamReviewPageView({
  attemptId,
  filter,
  preview,
}: {
  attemptId: string;
  filter?: 'all' | 'wrong' | 'unanswered';
  preview?: Parameters<typeof ExamReviewScreen>[0]['preview'];
}) {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.exams.review.title)}
      showBack
    >
      <ExamReviewScreen attemptId={attemptId} initialFilter={filter} preview={preview} />
    </StudentShell>
  );
}
