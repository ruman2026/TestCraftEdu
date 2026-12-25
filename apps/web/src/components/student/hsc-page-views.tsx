import type { SearchBoxPreview } from './search-box';
import { cleanTopicName } from '@/lib/hsc-nav';
import { StudentShell } from '@/components/layout/student-shell';
import {
  toHscChapterIslandProps,
  type HscChapterListDTO,
  type HscChapterPageDTO,
  type HscPaperListDTO,
  type HscSubjectListDTO,
} from '@/dto/public/questions';
import { hscPaperName } from '@/lib/hsc-nav';
import type { ViewFixture } from './board-page-views';
import { byLang, studentCopyByLang } from './copy';
import {
  HscChapterScreen,
  HscChaptersScreen,
  HscPapersScreen,
  HscSubjectsScreen,
  HscTopicAside,
  type HscChapterPreview,
} from './hsc-screens';

// The whole element tree of each HSC chapter-flow page (PUB-08…PUB-12): JSON-LD, shell and client screen. Shared by
// the routes, the preview gallery and the N.7 leak test, so the test renders exactly what a page sends. The chapter
// page's island props are cut down to the strict public schema here, before anything crosses into client components.

function JsonLd({ json }: { json: string | null }) {
  return json ? (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
  ) : null;
}

export function HscSubjectsPageView({
  data,
  jsonLd,
  fixture,
}: {
  data: HscSubjectListDTO;
  jsonLd: string | null;
  fixture?: ViewFixture;
}) {
  return (
    <>
      <JsonLd json={jsonLd} />
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang((t) => t.student.hsc.title)}
        {...fixture}
      >
        <HscSubjectsScreen data={data} />
      </StudentShell>
    </>
  );
}

export function HscPapersPageView({
  data,
  jsonLd,
  fixture,
}: {
  data: HscPaperListDTO;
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
        <HscPapersScreen data={data} />
      </StudentShell>
    </>
  );
}

export function HscChaptersPageView({
  data,
  jsonLd,
  fixture,
}: {
  data: HscChapterListDTO;
  jsonLd: string | null;
  fixture?: ViewFixture;
}) {
  return (
    <>
      <JsonLd json={jsonLd} />
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang((t) => hscPaperName(data.subject, data.paper, t.student))}
        showBack
        {...fixture}
      >
        <HscChaptersScreen data={data} />
      </StudentShell>
    </>
  );
}

export function HscChapterPageView({
  page,
  jsonLd,
  preview,
  searchPreview,
  fixture,
}: {
  page: HscChapterPageDTO;
  jsonLd: string | null;
  preview?: HscChapterPreview;
  searchPreview?: SearchBoxPreview;
  fixture?: ViewFixture;
}) {
  const props = toHscChapterIslandProps(page);
  return (
    <>
      <JsonLd json={jsonLd} />
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang(() =>
          props.topic ? cleanTopicName(props.topic.nameBn) : props.chapter.nameBn,
        )}
        showBack
        aside={<HscTopicAside page={props} />}
        searchPreview={searchPreview}
        {...fixture}
      >
        <HscChapterScreen page={props} preview={preview} />
      </StudentShell>
    </>
  );
}
