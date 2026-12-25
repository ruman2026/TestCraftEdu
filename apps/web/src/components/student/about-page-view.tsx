import { StudentShell } from '@/components/layout/student-shell';
import type { ViewFixture } from './board-page-views';
import { AboutScreen } from './about-screen';
import { byLang, studentCopyByLang } from './copy';

/** PUB-15 element tree, shared by the route, the preview gallery and the tests. */
export function AboutPageView({ fixture }: { fixture?: ViewFixture }) {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.about.title)}
      showBack
      {...fixture}
    >
      <AboutScreen text={byLang((t) => t.about)} />
    </StudentShell>
  );
}
