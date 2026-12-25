import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SearchPageView } from '@/components/student/search-page-views';
import { parseSearchParams } from '@/dto/public/search';
import { getDict } from '@/i18n';
import { authorize } from '@/lib/auth/authorize';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadSearchFacets } from '@/lib/public-browse';

// PUB-13 `/search` (PRD B.2 P2-S3, C.5, K.6, K.7). Rendered per request and never indexed (noindex here, and robots.txt
// disallows /search). The HTML carries the filter choices (names and slugs) only; results are fetched by the client
// from GET /api/search, which is rate-limited and returns the strict answer-free DTO.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: getDict('bn').student.search.title,
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SearchPage({ searchParams }: Props) {
  const session = await currentSession();
  const user = session?.user ?? null;
  if (!authorize(user, 'content.browse').ok) notFound(); // before any data access
  const raw = await searchParams;
  const parsed = parseSearchParams(raw);
  const params = parsed ?? {};
  const facets = await loadSearchFacets(getPrisma(), params);
  return (
    <SearchPageView
      params={params}
      invalid={parsed === null}
      facets={facets}
      signedIn={user !== null}
    />
  );
}
