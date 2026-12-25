import { describe, expect, it } from 'vitest';
import { toSearchText } from './normalize';
import { escapeLike, normalizeSearchQuery } from './search-query';

describe('normalizeSearchQuery (PRD C.5, E.9, L.8)', () => {
  it('normalizes exactly like the stored searchText', () => {
    for (const raw of ['নিউটনের ২য় সূত্র', 'Newton’s Law', 'pH মান', '$F = ma$ বল']) {
      const r = normalizeSearchQuery(raw);
      expect(r.ok && r.q).toBe(toSearchText(raw));
    }
  });

  it('Bengali and ASCII digits, Latin case and ZWJ/ZWNJ give one query', () => {
    const a = normalizeSearchQuery('১ম সূত্র');
    const b = normalizeSearchQuery('1ম সূত্র');
    expect(a).toEqual(b);
    expect(a.ok && a.q).toBe('1ম সূত্র');
    expect(normalizeSearchQuery('NEWTON')).toEqual(normalizeSearchQuery('newton'));
    expect(normalizeSearchQuery('র\u200D্যাব')).toEqual(normalizeSearchQuery('র্যাব'));
  });

  it('2–3 characters use the substring fallback, 4+ word similarity', () => {
    expect(normalizeSearchQuery('বল')).toMatchObject({ ok: true, mode: 'substring', length: 2 });
    expect(normalizeSearchQuery('তাপ')).toMatchObject({ ok: true, mode: 'substring', length: 3 });
    expect(normalizeSearchQuery('pH')).toMatchObject({ ok: true, q: 'ph', mode: 'substring' });
    expect(normalizeSearchQuery('নিউটন')).toMatchObject({ ok: true, mode: 'trgm' });
  });

  it('refuses short, letterless and overlong input with a code', () => {
    expect(normalizeSearchQuery('')).toEqual({ ok: false, code: 'TOO_SHORT' });
    expect(normalizeSearchQuery('  ')).toEqual({ ok: false, code: 'TOO_SHORT' });
    expect(normalizeSearchQuery('ক')).toEqual({ ok: false, code: 'TOO_SHORT' });
    expect(normalizeSearchQuery('২০২৪')).toEqual({ ok: false, code: 'NO_LETTERS' });
    expect(normalizeSearchQuery('?!...')).toEqual({ ok: false, code: 'NO_LETTERS' });
    expect(normalizeSearchQuery('= + 5')).toEqual({ ok: false, code: 'NO_LETTERS' });
    expect(normalizeSearchQuery('ক'.repeat(121))).toEqual({ ok: false, code: 'TOO_LONG' });
  });

  it('escapeLike escapes the ILIKE wildcards that survive normalization', () => {
    expect(escapeLike('50%_a\\b')).toBe('50\\%\\_a\\\\b');
  });
});
