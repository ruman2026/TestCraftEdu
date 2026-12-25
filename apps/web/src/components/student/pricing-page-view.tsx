import { StudentShell } from '@/components/layout/student-shell';
import type { PricingDTO } from '@/dto/plans/pricing';
import type { ViewFixture } from './board-page-views';
import { byLang, studentCopyByLang } from './copy';
import { PricingScreen, type PricingPreview } from './pricing-views';

/** PUB-14 element tree, shared by the route, the preview gallery and the tests. */
export function PricingPageView({
  data,
  fixture,
  preview,
}: {
  data: PricingDTO;
  fixture?: ViewFixture;
  preview?: PricingPreview;
}) {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.plans.pricing.title)}
      showBack
      {...fixture}
    >
      <PricingScreen data={data} preview={preview} />
    </StudentShell>
  );
}
