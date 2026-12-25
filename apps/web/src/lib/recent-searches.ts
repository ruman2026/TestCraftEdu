// Device-local recent searches (OV-07): the last few query texts typed on this device, one tap to search again.
// localStorage only, never sent to the server. What is read back is untrusted (another script, an old format, a
// hand edit), so every entry is checked and anything odd is dropped. Query text only: no filters, no results.

export const RECENT_SEARCH_KEY = 'tc.recentSearches.v1';
export const RECENT_SEARCH_MAX = 10;
/** Same bound as the search box (`searchParamsSchema.q`). */
const MAX_LEN = 200;
/** Fired on this tab after a write; the `storage` event only reaches other tabs. */
export const RECENT_SEARCH_EVENT = 'tc:recent-searches';

const clean = (q: string): string => q.replace(/\s+/g, ' ').trim();
/**
 * Two queries are the same search when they fold the same: NFC, case, Bengali digits, ZWJ/ZWNJ (the search
 * normalization's equivalences; @hsc/content-format itself is server-only, it pulls in node:crypto).
 */
const fold = (q: string): string =>
  q
    .normalize('NFC')
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .toLowerCase();
const sameSearch = (a: string, b: string) => fold(a) === fold(b);

export function parseRecentSearches(raw: string | null): string[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: string[] = [];
  for (const item of data.slice(0, RECENT_SEARCH_MAX * 2)) {
    if (typeof item !== 'string') continue;
    const q = clean(item);
    if (q === '' || q.length > MAX_LEN || out.some((o) => sameSearch(o, q))) continue;
    out.push(q);
  }
  return out.slice(0, RECENT_SEARCH_MAX);
}

/** The new query first; an equal one (after normalization) moves up instead of repeating; at most 10. */
export function addRecentSearch(list: string[], q: string): string[] {
  const c = clean(q);
  if (c === '' || c.length > MAX_LEN) return list;
  return [c, ...list.filter((o) => !sameSearch(o, c))].slice(0, RECENT_SEARCH_MAX);
}

function write(list: string[]): void {
  try {
    if (list.length === 0) window.localStorage.removeItem(RECENT_SEARCH_KEY);
    else window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(list));
  } catch {
    // storage disabled or full: nothing remembered, search still works
  }
  window.dispatchEvent(new Event(RECENT_SEARCH_EVENT));
}

function read(): string[] {
  try {
    return parseRecentSearches(window.localStorage.getItem(RECENT_SEARCH_KEY));
  } catch {
    return [];
  }
}

export const rememberSearch = (q: string) => write(addRecentSearch(read(), q));
export const forgetSearch = (q: string) => write(read().filter((o) => !sameSearch(o, q)));
export const clearRecentSearches = () => write([]);
