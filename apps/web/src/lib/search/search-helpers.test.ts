import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { studentCopy } from '@/components/student/copy';
import { activeFilterPills } from '@/components/student/search-filters';
import { getDict } from '@/i18n';
import {
  parseSearchParams,
  searchHref,
  searchItemSchema,
  searchResultSchema,
  withoutFilter,
} from '@/dto/public/search';
import { cleanTopicName, hscCrumbs, numberedTopicName } from '@/lib/hsc-nav';
import { addRecentSearch, parseRecentSearches, RECENT_SEARCH_MAX } from '@/lib/recent-searches';
import { scopeFromPath } from '@/lib/search-scope';
import * as sm from '@/preview/student-mocks';
import { decodeCursor, encodeCursor } from './cursor';
import { buildSnippet, highlightTerms } from './snippet';

// P2-S3 pure helpers: URL parsing and canonical URLs, pills, cursor, snippet highlighting, recent searches, the
// path-to-scope prefill and the locked টাইপ display rule.

describe('search URL (parseSearchParams, searchHref, withoutFilter)', () => {
  it('parses a full search; empty values are absent; unknown or repeated keys are refused', () => {
    expect(
      parseSearchParams({ q: 'নিউটন', subject: 'physics', yearFrom: '2018', has: '1', type: '' }),
    ).toEqual({ q: 'নিউটন', subject: 'physics', yearFrom: 2018, has: '1' });
    expect(parseSearchParams({ q: 'x', foo: '1' })).toBeNull();
    expect(parseSearchParams({ q: ['a', 'b'] })).toBeNull();
    expect(parseSearchParams({ my: 'bookmarked' })).toEqual({ my: 'bookmarked' });
    expect(parseSearchParams({ my: 'nonsense' })).toBeNull();
  });

  it('keeps the hierarchy: paper needs subject, chapter needs paper, টাইপ needs chapter; years in order', () => {
    expect(parseSearchParams({ paper: '1st-paper' })).toBeNull();
    expect(parseSearchParams({ subject: 'physics', chapter: 'dynamics' })).toBeNull();
    expect(
      parseSearchParams({ subject: 'physics', paper: '1st-paper', topic: 'projectile' }),
    ).toBeNull();
    expect(parseSearchParams({ yearFrom: '2024', yearTo: '2019' })).toBeNull();
  });

  it('one search has one URL (canonical key order, never a cursor)', () => {
    expect(searchHref({ type: 'mcq', q: 'তাপ', subject: 'physics', cursor: 'abc' })).toBe(
      '/search?q=%E0%A6%A4%E0%A6%BE%E0%A6%AA&subject=physics&type=mcq',
    );
    expect(searchHref({})).toBe('/search');
  });

  it('removing a filter removes the filters below it', () => {
    const p = {
      q: 'বল',
      subject: 'physics',
      paper: '1st-paper',
      chapter: 'dynamics',
      topic: 'projectile',
      board: 'dhaka',
    };
    expect(withoutFilter(p, 'subject')).toEqual({ q: 'বল', board: 'dhaka' });
    expect(withoutFilter(p, 'chapter')).toEqual({
      q: 'বল',
      subject: 'physics',
      paper: '1st-paper',
      board: 'dhaka',
    });
    expect(withoutFilter(p, 'topic').topic).toBeUndefined();
  });
});

describe('result DTO', () => {
  it('is strict: an answer-bearing field is refused', () => {
    const item = sm.MOCK_SEARCH_ITEMS[0]!;
    expect(searchItemSchema.safeParse(item).success).toBe(true);
    expect(searchItemSchema.safeParse({ ...item, correctOption: 'A' }).success).toBe(false);
    expect(searchItemSchema.safeParse({ ...item, explanationHtml: '<p>x</p>' }).success).toBe(
      false,
    );
    expect(
      searchResultSchema.safeParse({ items: [], nextCursor: null, total: null, answers: [] })
        .success,
    ).toBe(false);
  });
});

describe('filter pills', () => {
  const c = studentCopy(getDict('bn'));
  it('labels with real names (clean টাইপ, chapter with number, years range) and removes dependents', () => {
    const pills = activeFilterPills(
      {
        q: 'বল',
        subject: 'physics',
        paper: '1st-paper',
        chapter: 'dynamics',
        topic: 'projectile',
        type: 'cq',
        board: 'dhaka',
        yearFrom: 2018,
        yearTo: 2024,
        has: '1',
        my: 'wrong',
      },
      sm.MOCK_SEARCH_FACETS,
      c,
      'bn',
      true,
    );
    expect(pills.map((p) => p.label)).toEqual([
      'পদার্থবিজ্ঞান',
      'পদার্থবিজ্ঞান ১ম পত্র',
      'অধ্যায় ৩: গতিবিদ্যা',
      'প্রক্ষেপক গতি',
      bn.student.search.filters.typeCq,
      'ঢাকা',
      '২০১৮–২০২৪',
      bn.student.search.filters.has,
      bn.student.search.filters.myWrong,
    ]);
    expect(pills.find((p) => p.id === 'years')?.remove).toEqual(['yearFrom', 'yearTo']);
  });

  it('guests never see a my-status pill', () => {
    const pills = activeFilterPills(
      { q: 'বল', my: 'unseen' },
      sm.MOCK_SEARCH_FACETS,
      c,
      'bn',
      false,
    );
    expect(pills).toEqual([]);
  });
});

describe('cursor', () => {
  it('round-trips; anything malformed or tampered is null', () => {
    const cur = { s: 0.5, y: 2024, id: '01940000-0000-7000-8000-000000000001', h: 'abc' };
    const raw = encodeCursor(cur);
    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(raw)).toEqual(cur);
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(encodeCursor({ ...cur, s: 2 }))).toBeNull();
  });
});

describe('snippet', () => {
  it('highlights query words across digits, case and ZWJ; plain text only', () => {
    const parts = buildSnippet('নিউটনের ১ম সূত্র এবং Newton’s First Law', 'নিউটনের 1ম সূত্র newton');
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual([
      'নিউটনের',
      '১ম',
      'সূত্র',
      'Newton',
    ]);
    expect(parts.map((p) => p.text).join('')).toBe('নিউটনের ১ম সূত্র এবং Newton’s First Law');
  });

  it('a 2-letter query (pH) is highlighted; no query = no hits', () => {
    expect(buildSnippet('দ্রবণের pH মান ৭', 'ph').filter((p) => p.hit)).toEqual([
      { text: 'pH', hit: true },
    ]);
    expect(buildSnippet('দ্রবণের pH মান ৭', null).every((p) => !p.hit)).toBe(true);
    expect(highlightTerms('a নিউটন')).toEqual(['নিউটন']);
  });

  it('windows a long stem around the first hit with ellipses', () => {
    const long = `${'ক'.repeat(400)} তাপ ${'খ'.repeat(400)}`;
    const parts = buildSnippet(long, 'তাপ');
    const text = parts.map((p) => p.text).join('');
    expect(text.length).toBeLessThan(220);
    expect(text.startsWith('…')).toBe(true);
    expect(parts.some((p) => p.hit && p.text === 'তাপ')).toBe(true);
  });
});

describe('recent searches (OV-07)', () => {
  it('newest first, deduped after normalization, at most 10; garbage dropped', () => {
    let list: string[] = [];
    for (let i = 0; i < 12; i++) list = addRecentSearch(list, `খোঁজ ${i}`);
    expect(list).toHaveLength(RECENT_SEARCH_MAX);
    expect(list[0]).toBe('খোঁজ 11');
    list = addRecentSearch(list, '১ম সূত্র');
    list = addRecentSearch(list, '  1ম   সূত্র ');
    expect(list[0]).toBe('1ম সূত্র');
    expect(list.filter((q) => q.includes('সূত্র'))).toHaveLength(1);
    expect(addRecentSearch(['PH'], 'ph')).toEqual(['ph']);
    expect(parseRecentSearches('{"x":1}')).toEqual([]);
    expect(parseRecentSearches('nope')).toEqual([]);
    expect(parseRecentSearches(JSON.stringify(['ok', 3, '', 'x'.repeat(300), 'OK']))).toEqual([
      'ok',
    ]);
  });
});

describe('scope prefill from the path (OV-07)', () => {
  it('chapter, টাইপ and board pages give their scope; other pages none', () => {
    expect(scopeFromPath('/hsc/physics/1st-paper/dynamics')).toEqual({
      subject: 'physics',
      paper: '1st-paper',
      chapter: 'dynamics',
    });
    expect(scopeFromPath('/hsc/physics/1st-paper/dynamics/projectile')?.topic).toBe('projectile');
    expect(scopeFromPath('/board/dhaka/2024/physics')).toEqual({
      board: 'dhaka',
      yearFrom: 2024,
      yearTo: 2024,
      subject: 'physics',
    });
    expect(scopeFromPath('/board')).toBeNull();
    expect(scopeFromPath('/q/Q7K2M9Q')).toBeNull();
    expect(scopeFromPath('/')).toBeNull();
    expect(scopeFromPath('/hsc/BAD SLUG')).toBeNull();
  });
});

describe('টাইপ display rule', () => {
  it('clean name drops a typed number; numbered form counts by position in Bengali digits', () => {
    expect(cleanTopicName('টাইপ ৩: প্রক্ষেপক গতি')).toBe('প্রক্ষেপক গতি');
    expect(cleanTopicName('Type 2 - Projectile')).toBe('Projectile');
    expect(cleanTopicName('১. বৃত্তাকার গতি')).toBe('বৃত্তাকার গতি');
    expect(cleanTopicName('৩-মাত্রিক ভেক্টর')).toBe('৩-মাত্রিক ভেক্টর'); // a number inside a name stays
    expect(cleanTopicName('প্রক্ষেপক গতি')).toBe('প্রক্ষেপক গতি');
    expect(numberedTopicName(1, 'প্রক্ষেপক গতি', bn.student, 'bn')).toBe('টাইপ ১ · প্রক্ষেপক গতি');
    expect(numberedTopicName(12, 'টাইপ ৯: x', bn.student, 'en')).toBe('টাইপ 12 · x');
  });

  it('breadcrumbs show the clean name', () => {
    const crumbs = hscCrumbs(
      {
        subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
        paper: { slug: '1st-paper', nameBn: '১ম পত্র' },
        chapter: { slug: 'dynamics', nameBn: 'গতিবিদ্যা' },
        topic: { slug: 'projectile', nameBn: 'টাইপ ১: প্রক্ষেপক গতি' },
      },
      bn.student,
    );
    expect(crumbs.at(-1)?.label).toBe('প্রক্ষেপক গতি');
  });
});
