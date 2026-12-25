import { toSearchText } from './normalize';

// Search query normalization (PRD C.5, E.9, L.8). The query goes through exactly the same steps as the stored
// `searchText` (NFC, Bengali digits to ASCII, lowercase Latin, ZWJ/ZWNJ removed, math to tokens, punctuation
// stripped, spaces collapsed), so "১ম সূত্র" and "1ম সূত্র", or "Newton" and "newton", are the same query.

/** Raw input longer than this is refused before normalizing (nothing useful is that long). */
export const SEARCH_QUERY_MAX = 120;
/** Fewer normalized characters than this: refused (C.5). */
export const SEARCH_QUERY_MIN = 2;
/** From this many normalized characters on, word similarity (`<%`); below it, substring ILIKE (L.8). */
export const SEARCH_TRGM_MIN = 4;

export type SearchQueryResult =
  | { ok: true; q: string; mode: 'substring' | 'trgm'; length: number }
  | { ok: false; code: 'TOO_SHORT' | 'NO_LETTERS' | 'TOO_LONG' };

/** Code points, not UTF-16 units: a Bengali conjunct is several code points, as in pg_trgm and ILIKE. */
const codePoints = (s: string) => [...s].length;

export function normalizeSearchQuery(raw: string): SearchQueryResult {
  if (codePoints(raw) > SEARCH_QUERY_MAX) return { ok: false, code: 'TOO_LONG' };
  const q = toSearchText(raw);
  // Digits and punctuation only ("2024", "?!", "= +"): nothing a stem search can rank (C.5 edge case).
  if (!/\p{L}/u.test(q)) return { ok: false, code: raw.trim() ? 'NO_LETTERS' : 'TOO_SHORT' };
  const length = codePoints(q.replace(/ /g, ''));
  if (length < SEARCH_QUERY_MIN) return { ok: false, code: 'TOO_SHORT' };
  return { ok: true, q, mode: length < SEARCH_TRGM_MIN ? 'substring' : 'trgm', length };
}

/** `%`, `_` and `\` survive normalization (`%` is a kept math operator): escape them for `ILIKE … ESCAPE '\'`. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
