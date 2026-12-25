import type { SearchParams } from '@/dto/public/search';

// OV-07 prefill: the scope of the page the search box was opened on, read from the path alone (slugs, no names, no
// request). `/hsc/s/p/c[/t]` → that subject, paper and chapter (and টাইপ); `/board/b[/y[/s]]` → that board, year and
// subject. Anything else has no scope. The student can switch it off before searching.

const SLUG = /^[a-z0-9-]{1,64}$/;
const YEAR = /^(19[5-9]\d|20\d\d|2100)$/;

export type SearchScopeParams = Pick<
  SearchParams,
  'subject' | 'paper' | 'chapter' | 'topic' | 'board' | 'yearFrom' | 'yearTo'
>;

export function scopeFromPath(pathname: string | null | undefined): SearchScopeParams | null {
  if (!pathname) return null;
  let parts: string[];
  try {
    parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  const [root, a, b, c, d] = parts;
  const ok = (s: string | undefined): s is string => s !== undefined && SLUG.test(s);
  if (root === 'hsc' && ok(a)) {
    const out: SearchScopeParams = { subject: a };
    if (ok(b)) out.paper = b;
    if (ok(b) && ok(c)) out.chapter = c;
    if (ok(b) && ok(c) && ok(d)) out.topic = d;
    return out;
  }
  if (root === 'board' && ok(a)) {
    const out: SearchScopeParams = { board: a };
    if (b !== undefined && YEAR.test(b)) {
      out.yearFrom = Number(b);
      out.yearTo = Number(b);
      if (ok(c)) out.subject = c;
    }
    return out;
  }
  return null;
}
