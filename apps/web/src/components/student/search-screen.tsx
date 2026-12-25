'use client';

import Link from 'next/link';
import Form from 'next/form';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import {
  SEARCH_ERROR_CODES,
  SEARCH_KEYS,
  SEARCH_PAGE_SIZE,
  SEARCH_PATH,
  searchHref,
  searchQuery,
  searchResultSchema,
  withoutFilter,
  type SearchErrorCode,
  type SearchFacetsDTO,
  type SearchItemDTO,
  type SearchParams,
} from '@/dto/public/search';
import { cleanTopicName, hscPaperName } from '@/lib/hsc-nav';
import { rememberSearch } from '@/lib/recent-searches';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { SearchIcon, SlidersIcon, XIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { activeFilterPills, SearchFilterPanel, SearchFiltersSheet } from './search-filters';
import { useStudent } from './student-context';

// PUB-13 `/search` (PRD C.5, K.6, L.3, L.8). Results come from GET /api/search on the client (personal, rate-limited,
// never in the HTML), re-validated with the strict DTO. Each card: type and paper as the title (never the question
// code), the stem snippet with the query highlighted (text nodes and <mark>, never injected HTML), and badges for
// subject/chapter/টাইপ and board ’year. No answers anywhere: the card links to PUB-07, where the answer is one tap away.

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok' }
  | { kind: 'code'; code: SearchErrorCode }
  | { kind: 'rateLimited' }
  | { kind: 'offline' }
  | { kind: 'error' };

export interface SearchPreview {
  status: Status['kind'];
  code?: SearchErrorCode;
  items?: SearchItemDTO[];
  nextCursor?: string | null;
  total?: { n: number; capped: boolean } | null;
  filtersOpen?: boolean;
}

const hasFilters = (p: SearchParams) =>
  Boolean(p.subject || p.board || p.type || p.yearFrom || p.yearTo || p.has || p.my || p.chapter);

const twoDigits = (n: number, lang: Lang) =>
  new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    minimumIntegerDigits: 2,
    useGrouping: false,
  }).format(n % 100);

const BADGE = 'rounded-pill bg-tint px-3 py-1 text-caption text-ink-muted';

function ResultCard({ item }: { item: SearchItemDTO }) {
  const { lang, c } = useStudent();
  const q = c.student.question;
  const type = item.type === 'MCQ' ? q.titleMcq : q.titleCq;
  const title =
    item.subject && item.paper
      ? fmt(c.student.search.cardTitle, {
          type,
          paper: hscPaperName(item.subject, item.paper, c.student),
        })
      : type;
  return (
    <li>
      <article
        className="relative flex flex-col gap-3 rounded-sheet border border-hairline bg-surface p-4 hover:bg-tint"
        data-testid="search-result"
      >
        <h2 className="text-caption text-ink-muted">
          {/* the whole card is the link (stretched); the question code stays in the URL only */}
          <Link
            href={STUDENT_ROUTES.question(item.publicCode)}
            className="after:absolute after:inset-0 after:rounded-sheet focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand"
          >
            {title}
          </Link>
        </h2>
        <p className="text-body text-ink">
          {item.snippet.map((part, i) =>
            part.hit ? (
              <mark key={i} className="rounded-sm bg-brand-tint px-0.5 text-brand">
                {part.text}
              </mark>
            ) : (
              <span key={i}>{part.text}</span>
            ),
          )}
        </p>
        <ul className="flex flex-wrap gap-2">
          {item.chapter && <li className={BADGE}>{item.chapter.nameBn}</li>}
          {item.topic && <li className={BADGE}>{cleanTopicName(item.topic.nameBn)}</li>}
          {item.appearances.map((a) => (
            <li key={`${a.bodySlug}:${a.year}`} className={BADGE}>
              {fmt(q.boardYear, { body: a.bodyNameBn, yy: twoDigits(a.year, lang) })}
            </li>
          ))}
          {item.moreAppearances > 0 && (
            <li className={BADGE}>
              {fmt(c.student.search.moreBoards, { n: formatCount(item.moreAppearances, lang) })}
            </li>
          )}
        </ul>
      </article>
    </li>
  );
}

function ResultsSkeleton() {
  const { c } = useStudent();
  return (
    <DelayedSkeleton label={c.student.search.loading}>
      <ul className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex flex-col gap-3 rounded-sheet border border-hairline p-4">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </li>
        ))}
      </ul>
    </DelayedSkeleton>
  );
}

export function SearchScreen({
  params,
  invalid,
  facets,
  signedIn,
  preview,
}: {
  params: SearchParams;
  invalid?: boolean;
  facets: SearchFacetsDTO;
  signedIn: boolean;
  preview?: SearchPreview;
}) {
  const { lang, c } = useStudent();
  const s = c.student.search;
  const online = useOnline();
  const key = searchQuery(params);
  const searchable = Boolean(params.q?.trim()) || hasFilters(params);

  const [status, setStatus] = useState<Status>(
    preview
      ? preview.status === 'code'
        ? { kind: 'code', code: preview.code ?? 'TOO_SHORT' }
        : ({ kind: preview.status } as Status)
      : invalid
        ? { kind: 'code', code: 'BAD_REQUEST' }
        : { kind: searchable ? 'loading' : 'idle' },
  );
  const [items, setItems] = useState<SearchItemDTO[]>(preview?.items ?? []);
  const [nextCursor, setNextCursor] = useState<string | null>(preview?.nextCursor ?? null);
  const [total, setTotal] = useState(preview?.total ?? null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(preview?.filtersOpen ?? false);
  const [text, setText] = useState(params.q ?? '');
  const seq = useRef(0);
  const [nonce, setNonce] = useState(0);

  useEffect(() => setText(params.q ?? ''), [params.q]);

  const fetchPage = useCallback(
    async (cursor: string | null) => {
      const res = await fetch(`/api/search?${searchQuery(params, cursor)}`, {
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      });
      if (res.status === 429) return { kind: 'rateLimited' } as const;
      if (res.status === 400) {
        const body: unknown = await res.json().catch(() => null);
        const code = (body as { code?: unknown } | null)?.code;
        return {
          kind: 'code',
          code: (SEARCH_ERROR_CODES as readonly unknown[]).includes(code)
            ? (code as SearchErrorCode)
            : 'BAD_REQUEST',
        } as const;
      }
      if (!res.ok) throw new Error(String(res.status));
      return { kind: 'ok', data: searchResultSchema.parse(await res.json()) } as const;
    },
    [params],
  );

  // A new URL is a new search: start over from the first page.
  useEffect(() => {
    if (preview) return;
    if (invalid) {
      seq.current++; // drop any fetch still in flight from the previous URL
      setItems([]);
      setNextCursor(null);
      setStatus({ kind: 'code', code: 'BAD_REQUEST' });
      return;
    }
    if (!searchable) {
      setStatus({ kind: 'idle' });
      return;
    }
    if (!navigator.onLine) {
      setStatus({ kind: 'offline' });
      return;
    }
    const mine = ++seq.current;
    setStatus({ kind: 'loading' });
    setItems([]);
    setNextCursor(null);
    setTotal(null);
    setMoreFailed(false);
    fetchPage(null)
      .then((r) => {
        if (mine !== seq.current) return;
        if (r.kind === 'ok') {
          setItems(r.data.items);
          setNextCursor(r.data.nextCursor);
          setTotal(r.data.total);
          setStatus({ kind: 'ok' });
        } else setStatus(r);
      })
      .catch(() => {
        if (mine === seq.current) setStatus({ kind: navigator.onLine ? 'error' : 'offline' });
      });
    // `key` is the search itself (fetchPage changes with it); `nonce` is a retry
  }, [key, preview, invalid, searchable, fetchPage, nonce]);

  // Back online after an offline failure: try again by itself (K.8).
  useEffect(() => {
    if (online && status.kind === 'offline' && !preview) setNonce((n) => n + 1);
  }, [online, status.kind, preview]);

  const loadMore = () => {
    if (!nextCursor || loadingMore || preview) return;
    setLoadingMore(true);
    setMoreFailed(false);
    const mine = seq.current;
    fetchPage(nextCursor)
      .then((r) => {
        if (mine !== seq.current) return;
        if (r.kind === 'ok') {
          setItems((have) => {
            const known = new Set(have.map((i) => i.publicCode));
            return [...have, ...r.data.items.filter((i) => !known.has(i.publicCode))];
          });
          setNextCursor(r.data.nextCursor);
        } else if (r.kind === 'rateLimited') setStatus(r);
        else setMoreFailed(true);
      })
      .catch(() => setMoreFailed(true))
      .finally(() => setLoadingMore(false));
  };

  const pills = activeFilterPills(params, facets, c, lang, signedIn);
  const clearAll = searchHref(params.q ? { q: params.q } : {});
  const countLine =
    status.kind === 'ok' && items.length > 0
      ? total
        ? fmt(total.capped ? s.resultsMore : s.results, { n: formatCount(total.n, lang) })
        : nextCursor
          ? fmt(s.resultsMore, { n: formatCount(SEARCH_PAGE_SIZE, lang) })
          : fmt(s.results, { n: formatCount(items.length, lang) })
      : null;
  const filterCount = pills.length;
  const retry = () => setNonce((n) => n + 1);

  return (
    <div
      className="flex flex-col gap-4 desktop:grid desktop:grid-cols-[260px_minmax(0,1fr)] desktop:items-start desktop:gap-8"
      data-testid="search-page"
    >
      <aside
        className="sticky top-20 hidden flex-col gap-3 desktop:flex"
        aria-labelledby="filters-col"
      >
        <h2 id="filters-col" className="text-section text-ink">
          {s.filters.title}
        </h2>
        <SearchFilterPanel key={key} params={params} facets={facets} signedIn={signedIn} />
      </aside>

      <div className="flex min-w-0 flex-col gap-4">
        <h1 className="sr-only">{s.title}</h1>
        {/* GET form to /search: the typed text plus the current filters (hidden, canonical order), no cursor */}
        <Form
          action={SEARCH_PATH}
          prefetch={false}
          role="search"
          onSubmit={(e) => {
            if (!online) return e.preventDefault();
            const q = text.trim();
            if (q) rememberSearch(q);
          }}
          className="flex items-center gap-2"
        >
          {SEARCH_KEYS.map((k) =>
            k === 'q' || params[k] === undefined ? null : (
              <input key={k} type="hidden" name={k} value={String(params[k])} />
            ),
          )}
          <div className="relative flex min-w-0 flex-1 items-center">
            <SearchIcon size={20} className="pointer-events-none absolute start-3 text-ink-muted" />
            <input
              type="search"
              name="q"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={200}
              autoComplete="off"
              enterKeyHint="search"
              aria-label={s.inputLabel}
              placeholder={s.placeholder}
              className="h-12 w-full min-w-0 rounded-pill border-[1.5px] border-control bg-surface ps-10 pe-4 text-ui text-ink"
            />
          </div>
          <Button type="submit" variant="primary" disabled={!online}>
            {s.submit}
          </Button>
        </Form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
            className="tap inline-flex min-h-12 items-center gap-2 rounded-pill border-[1.5px] border-control bg-surface px-4 text-ui text-ink hover:bg-tint desktop:hidden"
            data-testid="open-filters"
          >
            <SlidersIcon size={18} />
            {filterCount > 0
              ? fmt(s.filters.openCount, { n: formatCount(filterCount, lang) })
              : s.filters.open}
          </button>
          {countLine && (
            <p className="text-ui text-ink-muted" aria-live="polite" data-testid="search-count">
              {countLine}
            </p>
          )}
        </div>

        {pills.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <ul
              aria-label={s.filters.active}
              className="flex flex-wrap gap-2"
              data-testid="filter-pills"
            >
              {pills.map((p) => (
                <li key={p.id}>
                  <Link
                    href={searchHref(p.remove.reduce((acc, k) => withoutFilter(acc, k), params))}
                    aria-label={fmt(s.filters.remove, { label: p.label })}
                    className="tap inline-flex min-h-12 items-center"
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-pill bg-brand-tint py-1.5 ps-4 pe-3 text-ui text-brand">
                      {p.label}
                      <XIcon size={16} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href={clearAll}
              className="tap inline-flex min-h-12 items-center px-2 text-ui text-brand hover:underline"
            >
              {s.clearAll}
            </Link>
          </div>
        )}

        <section aria-label={s.resultsLabel} aria-busy={status.kind === 'loading'}>
          {status.kind === 'idle' && <EmptyState message={s.start} />}
          {status.kind === 'loading' && <ResultsSkeleton />}
          {status.kind === 'offline' && <Banner tone="offline">{s.offline}</Banner>}
          {status.kind === 'rateLimited' && <Banner tone="warning">{s.rateLimited}</Banner>}
          {status.kind === 'code' && (
            <EmptyState
              message={s.errors[status.code]}
              action={
                status.code === 'NEEDS_SCOPE' || status.code === 'NEEDS_QUERY' ? (
                  <Button variant="secondary" onClick={() => setSheetOpen(true)}>
                    {s.filters.open}
                  </Button>
                ) : status.code === 'BAD_REQUEST' || status.code === 'BAD_CURSOR' ? (
                  <Link href={clearAll} className="text-ui text-brand underline">
                    {s.clearAll}
                  </Link>
                ) : undefined
              }
            />
          )}
          {status.kind === 'error' && (
            <ErrorState
              message={c.errorTitle}
              referenceLabel={c.student.practice.reference}
              action={
                <Button variant="secondary" onClick={retry}>
                  {c.common.retry}
                </Button>
              }
            />
          )}
          {status.kind === 'ok' &&
            (items.length === 0 ? (
              <EmptyState
                message={s.empty}
                action={
                  pills.length > 0 ? (
                    <Link href={clearAll} className="text-ui text-brand underline">
                      {s.filters.reset}
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <ul className="flex flex-col gap-3" data-testid="search-results">
                {items.map((i) => (
                  <ResultCard key={i.publicCode} item={i} />
                ))}
              </ul>
            ))}
        </section>

        {status.kind === 'ok' && nextCursor && (
          <div className="flex flex-col items-start gap-3" aria-live="polite">
            <Button
              variant="secondary"
              onClick={loadMore}
              loading={loadingMore}
              loadingLabel={c.common.working}
            >
              {c.student.board.loadMore}
            </Button>
            {moreFailed && (
              <Banner
                tone="error"
                action={
                  <button
                    type="button"
                    onClick={loadMore}
                    className="shrink-0 text-ui text-brand underline"
                  >
                    {c.common.retry}
                  </button>
                }
              >
                {c.errorTitle}
              </Banner>
            )}
          </div>
        )}
      </div>

      <SearchFiltersSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        params={params}
        facets={facets}
        signedIn={signedIn}
      />
    </div>
  );
}
