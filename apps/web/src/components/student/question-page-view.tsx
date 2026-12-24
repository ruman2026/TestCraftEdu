import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { QuestionAside, QuestionScreen } from '@/components/student/question-screen';
import { toQuestionIslandProps, type QuestionPageDTO } from '@/dto/public/questions';
import { topBarTitle } from '@/lib/question-page';

// The whole element tree of PUB-07 `/q/[publicCode]`: JSON-LD, shell, side column and the client screen. One function
// shared by the page and the N.7 leak test, so the test renders exactly what the page sends. Server component: the
// island props are cut down to their strict public schemas here, before anything crosses into client components.
export function QuestionPageView({
  page,
  jsonLd,
  googleAction,
}: {
  page: QuestionPageDTO;
  jsonLd: string | null;
  googleAction?: (formData: FormData) => Promise<void>;
}) {
  const props = toQuestionIslandProps(page);
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />}
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang((t) => topBarTitle(page, t))}
        showBack
        aside={<QuestionAside aside={props.aside} />}
      >
        <QuestionScreen page={props.screen} googleAction={googleAction} />
      </StudentShell>
    </>
  );
}
