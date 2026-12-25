import { StudentShell } from '@/components/layout/student-shell';
import {
  searchFacetsSchema,
  searchParamsSchema,
  type SearchFacetsDTO,
  type SearchParams,
} from '@/dto/public/search';
import type { ViewFixture } from './board-page-views';
import { byLang, studentCopyByLang } from './copy';
import type { SearchBoxPreview } from './search-box';
import { SearchScreen, type SearchPreview } from './search-screen';

// The whole element tree of PUB-13: shell (wide, filters left on desktop) and the client screen. Shared by the route,
// the preview gallery and the N.7 leak test. The page HTML holds names for filters only: no question, no result.

export function SearchPageView({
  params,
  invalid,
  facets,
  signedIn,
  preview,
  searchPreview,
  fixture,
}: {
  params: SearchParams;
  /** The URL did not parse: the screen says so and offers a reset instead of searching. */
  invalid?: boolean;
  facets: SearchFacetsDTO;
  signedIn: boolean;
  preview?: SearchPreview;
  searchPreview?: SearchBoxPreview;
  fixture?: ViewFixture;
}) {
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.search.title)}
      wide
      searchPreview={searchPreview}
      {...fixture}
    >
      <SearchScreen
        params={searchParamsSchema.parse(params)}
        invalid={invalid}
        facets={searchFacetsSchema.parse(facets)}
        signedIn={signedIn}
        preview={preview}
      />
    </StudentShell>
  );
}
