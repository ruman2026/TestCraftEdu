import { StudentShell } from '@/components/layout/student-shell';
import {
  toBoardPaperIslandProps,
  type BoardChooserDTO,
  type BoardPaperPageDTO,
  type BoardPapersDTO,
  type BoardSubjectsDTO,
  type BoardYearsDTO,
} from '@/dto/public/questions';
import { boardName, boardYearName, paperName } from '@/lib/board-nav';
import {
  BoardPaperJump,
  BoardPaperProvider,
  BoardPaperScreen,
  type BoardPaperPreview,
} from './board-paper-screen';
import {
  BoardChooserScreen,
  BoardPapersScreen,
  BoardSubjectsScreen,
  BoardYearsScreen,
} from './board-screens';
import { byLang, studentCopyByLang } from './copy';
import type { RecentPaper } from '@/lib/recent-papers';
import { getDict, type Lang } from '@/i18n';

// The whole element tree of each Board Questions page (PUB-02…PUB-06): JSON-LD, shell and client screen. Shared by the
// routes, the preview gallery and the N.7 leak test, so the test renders exactly what a page sends. Server
// components: the paper page's island props are cut down to the strict public schema here, before anything crosses
// into client components.

function JsonLd({ json }: { json: string | null }) {
  return json ? (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
  ) : null;
}

/** Gallery and tests only: a fixed language and path (the live app reads the device and the router). */
export interface ViewFixture {
  lang?: Lang;
  pathname?: string;
}

export function BoardChooserPageView({
  data,
  jsonLd,
  recent,
  fixture,
}: {
  data: BoardChooserDTO;
  jsonLd: string | null;
  recent?: RecentPaper[];
  fixture?: ViewFixture;
}) {
  return (
    <>
      <JsonLd json={jsonLd} />
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang((t) => t.student.nav.board)}
        {...fixture}
      >
        <BoardChooserScreen data={data} recent={recent} />
      </StudentShell>
    </>
  );
}

export function BoardYearsPageView({
  data,
  jsonLd,
  fixture,
}: {
  data: BoardYearsDTO;
  jsonLd: string | null;
  fixture?: ViewFixture;
}) {
  return (
    <>
      <JsonLd json={jsonLd} />
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang((t) => boardName(data.body, t.student))}
        showBack
        {...fixture}
      >
        <BoardYearsScreen data={data} />
      </StudentShell>
    </>
  );
}

export function BoardSubjectsPageView({
  data,
  jsonLd,
  fixture,
}: {
  data: BoardSubjectsDTO;
  jsonLd: string | null;
  fixture?: ViewFixture;
}) {
  return (
    <>
      <JsonLd json={jsonLd} />
      <StudentShell
        copy={studentCopyByLang()}
        title={{
          bn: boardYearName(data.body, data.year, getDict('bn').student, 'bn'),
          en: boardYearName(data.body, data.year, getDict('en').student, 'en'),
        }}
        showBack
        {...fixture}
      >
        <BoardSubjectsScreen data={data} />
      </StudentShell>
    </>
  );
}

export function BoardPapersPageView({
  data,
  jsonLd,
  fixture,
}: {
  data: BoardPapersDTO;
  jsonLd: string | null;
  fixture?: ViewFixture;
}) {
  return (
    <>
      <JsonLd json={jsonLd} />
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang(() => data.subject.nameBn)}
        showBack
        {...fixture}
      >
        <BoardPapersScreen data={data} />
      </StudentShell>
    </>
  );
}

export function BoardPaperPageView({
  page,
  jsonLd,
  googleAction,
  preview,
  fixture,
}: {
  page: BoardPaperPageDTO;
  jsonLd: string | null;
  googleAction?: (formData: FormData) => Promise<void>;
  preview?: BoardPaperPreview;
  fixture?: ViewFixture;
}) {
  const props = toBoardPaperIslandProps(page);
  const ctx = { subjectNameBn: props.subject.nameBn, paper: props.paper };
  return (
    <>
      <JsonLd json={jsonLd} />
      <BoardPaperProvider page={props} preview={preview}>
        <StudentShell
          copy={studentCopyByLang()}
          title={byLang((t) => paperName(ctx, t.student))}
          showBack
          aside={<BoardPaperJump />}
          {...fixture}
        >
          <BoardPaperScreen googleAction={googleAction} personalPreview={preview?.personal} />
        </StudentShell>
      </BoardPaperProvider>
    </>
  );
}
