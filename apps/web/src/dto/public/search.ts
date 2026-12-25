import { z } from 'zod';
import { PUBLIC_CODE_PATTERN } from './questions';

// Search (PRD C.5, K.6, L.3, L.8; PUB-13, OV-08). One parser for the `/search` URL and `GET /api/search`, so the page
// and the API can never disagree. The result DTO is strict and holds no answer-bearing field: a question code (for
// the link only), a plain-text stem snippet with highlight flags, names for badges, and board/year appearances.

const slug = z.string().regex(/^[a-z0-9-]{1,64}$/);
const year = z.coerce.number().int().min(1950).max(2100);

export const SEARCH_PAGE_SIZE = 20;
/** Signed-in totals are counted up to this many (no COUNT(*) over everything on a hot path, L.8). */
export const SEARCH_TOTAL_CAP = 1000;
export const SEARCH_PATH = '/search';

export const searchParamsSchema = z
  .object({
    q: z.string().max(200).optional(),
    subject: slug.optional(),
    paper: slug.optional(),
    chapter: slug.optional(),
    /** টাইপ (student copy) = Topic. */
    topic: slug.optional(),
    type: z.enum(['mcq', 'cq']).optional(),
    board: slug.optional(),
    yearFrom: year.optional(),
    yearTo: year.optional(),
    /** Has at least one board/exam appearance. */
    has: z.literal('1').optional(),
    /** Signed-in only; ignored for guests. `bookmarked` arrives with the Bookmark table (P2-S4). */
    my: z.enum(['unseen', 'wrong']).optional(),
    cursor: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,300}$/)
      .optional(),
  })
  .strict()
  .refine((p) => p.paper === undefined || p.subject !== undefined, { path: ['paper'] })
  .refine((p) => p.chapter === undefined || p.paper !== undefined, { path: ['chapter'] })
  .refine((p) => p.topic === undefined || p.chapter !== undefined, { path: ['topic'] })
  .refine((p) => p.yearFrom === undefined || p.yearTo === undefined || p.yearFrom <= p.yearTo, {
    path: ['yearTo'],
  });
export type SearchParams = z.infer<typeof searchParamsSchema>;

/** The URL query → params; null on anything malformed, repeated or unknown. Empty values count as absent. */
export function parseSearchParams(
  raw: Record<string, string | string[] | undefined>,
): SearchParams | null {
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    if (typeof v !== 'string') return null;
    if (v.trim() === '') continue;
    flat[k] = v;
  }
  const r = searchParamsSchema.safeParse(flat);
  return r.success ? r.data : null;
}

/** Stable key order, so one search has one URL. `cursor` is never part of a page URL. */
export const SEARCH_KEYS = [
  'q',
  'subject',
  'paper',
  'chapter',
  'topic',
  'type',
  'board',
  'yearFrom',
  'yearTo',
  'has',
  'my',
] as const satisfies ReadonlyArray<keyof SearchParams>;
export type SearchFilterKey = Exclude<(typeof SEARCH_KEYS)[number], 'q'>;

export function searchQuery(p: Partial<SearchParams>, cursor?: string | null): string {
  const q = new URLSearchParams();
  for (const k of SEARCH_KEYS) {
    const v = p[k];
    if (v !== undefined && v !== '') q.set(k, String(v));
  }
  if (cursor) q.set('cursor', cursor);
  return q.toString();
}

export const searchHref = (p: Partial<SearchParams>) => {
  const qs = searchQuery(p);
  return qs ? `${SEARCH_PATH}?${qs}` : SEARCH_PATH;
};

/** Removing a filter also removes the filters that depend on it (paper → chapter → topic). */
export function withoutFilter(p: SearchParams, key: SearchFilterKey): SearchParams {
  const next: SearchParams = { ...p };
  delete next[key];
  delete next.cursor;
  if (key === 'subject') delete next.paper;
  if (key === 'subject' || key === 'paper') delete next.chapter;
  if (key === 'subject' || key === 'paper' || key === 'chapter') delete next.topic;
  return next;
}

// ───────── Result ─────────

const node = z.object({ slug: z.string(), nameBn: z.string() }).strict();

export const searchItemSchema = z
  .object({
    /** For the link to `/q/[publicCode]` only; never shown as a title. */
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    type: z.enum(['MCQ', 'CQ']),
    /** Plain text, already windowed; `hit` parts are the query matches. Rendered as text nodes, never HTML. */
    snippet: z.array(z.object({ text: z.string().max(400), hit: z.boolean() }).strict()).max(41),
    subject: node.nullable(),
    paper: node.extend({ isSingle: z.boolean() }).strict().nullable(),
    chapter: node.nullable(),
    topic: node.nullable(),
    appearances: z
      .array(
        z
          .object({
            bodySlug: z.string(),
            bodyNameBn: z.string(),
            isAllBoards: z.boolean(),
            year: z.number().int(),
          })
          .strict(),
      )
      .max(3),
    moreAppearances: z.number().int().min(0),
  })
  .strict();
export type SearchItemDTO = z.infer<typeof searchItemSchema>;

export const searchResultSchema = z
  .object({
    items: z.array(searchItemSchema).max(SEARCH_PAGE_SIZE),
    nextCursor: z.string().nullable(),
    /**
     * Signed-in students, first page only: matches counted up to SEARCH_TOTAL_CAP (`capped` = there are more).
     * Guests never get a total (C.5 anti-scraping): the page shows "২০+" when there is a next page.
     */
    total: z
      .object({ n: z.number().int().min(0), capped: z.boolean() })
      .strict()
      .nullable(),
  })
  .strict();
export type SearchResultDTO = z.infer<typeof searchResultSchema>;

// ───────── Filter choices (OV-08) ─────────

/** What the filter sheet can offer: names and slugs of active nodes, boards with papers, the year span. */
export const searchFacetsSchema = z
  .object({
    subjects: z
      .array(
        node
          .extend({
            papers: z
              .array(
                node
                  .extend({
                    isSingle: z.boolean(),
                    chapters: z
                      .array(node.extend({ chapterNo: z.number().int() }).strict())
                      .max(60),
                  })
                  .strict(),
              )
              .max(10),
          })
          .strict(),
      )
      .max(100),
    /** The selected chapter's টাইপ list in its sort order (empty without a chapter). */
    topics: z.array(node).max(100),
    boards: z.array(node).max(50),
    years: z.object({ min: z.number().int(), max: z.number().int() }).strict().nullable(),
  })
  .strict();
export type SearchFacetsDTO = z.infer<typeof searchFacetsSchema>;

/** 400 codes the page turns into copy (never shown raw). */
export const SEARCH_ERROR_CODES = [
  'TOO_SHORT',
  'NO_LETTERS',
  'TOO_LONG',
  'NEEDS_SCOPE',
  'NEEDS_QUERY',
  'BAD_CURSOR',
  'BAD_REQUEST',
] as const;
export type SearchErrorCode = (typeof SEARCH_ERROR_CODES)[number];
