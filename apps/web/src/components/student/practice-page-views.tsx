import { StudentShell } from '@/components/layout/student-shell';
import { practiceHubSchema, type PracticeHubDTO } from '@/dto/student/practice-hub';
import { practiceSourceSchema, type PracticeSource } from '@/dto/student/practice-session';
import type { ViewFixture } from './board-page-views';
import { byLang, studentCopyByLang } from './copy';
import {
  PracticeHubScreen,
  PracticeSessionScreen,
  type PracticeSessionPreview,
} from './practice-screens';

// The whole element tree of STU-01 and STU-02: shell and client screen. Shared by the routes, the preview gallery and
// the N.7 leak test, so the test renders exactly what a page sends. Props are cut to their strict schemas here.

type GoogleAction = (formData: FormData) => void | Promise<void>;

export function PracticeHubPageView({
  data,
  googleAction,
  previewSheet,
  fixture,
}: {
  data: PracticeHubDTO;
  googleAction?: GoogleAction;
  previewSheet?: boolean;
  fixture?: ViewFixture;
}) {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.practice.sessionTitle)}
      {...fixture}
    >
      <PracticeHubScreen
        data={practiceHubSchema.parse(data)}
        googleAction={googleAction}
        previewSheet={previewSheet}
      />
    </StudentShell>
  );
}

export function PracticeSessionPageView({
  source,
  seed,
  signedIn,
  guestQuestionsPerDay,
  googleAction,
  preview,
  fixture,
}: {
  source: PracticeSource;
  seed: string | null;
  signedIn: boolean;
  guestQuestionsPerDay: number;
  googleAction?: GoogleAction;
  preview?: PracticeSessionPreview;
  fixture?: ViewFixture;
}) {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.practice.sessionTitle)}
      showBack
      {...fixture}
    >
      <PracticeSessionScreen
        source={practiceSourceSchema.parse(source)}
        seed={seed}
        signedIn={signedIn}
        guestQuestionsPerDay={guestQuestionsPerDay}
        googleAction={googleAction}
        preview={preview}
      />
    </StudentShell>
  );
}
