import { studentCopyByLang } from '@/components/student/copy';
import { StudentCopyProvider } from '@/components/student/student-context';
import type { Lang } from '@/i18n';
import { LiveExam, type LivePreview } from './live-exam';

// STU-06 element tree, kept apart from the result/review views so the live page's JS never bundles a post-submission
// schema (PRD N.7). Deliberately NOT inside StudentShell: no bottom nav, search or language toggle.
export function LiveExamPageView({
  attemptId,
  lang,
  preview,
}: {
  attemptId: string;
  lang?: Lang;
  preview?: LivePreview;
}) {
  return (
    <StudentCopyProvider copy={studentCopyByLang()} lang={lang}>
      <LiveExam attemptId={attemptId} preview={preview} />
    </StudentCopyProvider>
  );
}
