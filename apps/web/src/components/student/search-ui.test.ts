import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { formatCount } from '@/i18n';
import { bn } from '@/i18n/bn';
import { SEARCH_KEYS } from '@/dto/public/search';
import * as sm from '@/preview/student-mocks';
import { HscChapterPageView } from './hsc-page-views';
import { SearchPageView } from './search-page-views';
import type { SearchPreview } from './search-screen';

// PUB-13, OV-07, OV-08 and the টাইপ display rule, rendered the way the server renders them (react-dom/server).

const S = bn.student.search;
const F = S.filters;
const html = (el: ReactNode) => renderToStaticMarkup(el as never);
const fixture = (pathname: string) => ({ lang: 'bn' as const, pathname });
const base = { q: 'নিউটনের সূত্র', subject: 'physics', type: 'mcq' as const, yearFrom: 2018 };

const page = (preview: SearchPreview, opts: { signedIn?: boolean; params?: object } = {}) =>
  html(
    createElement(SearchPageView, {
      params: opts.params ?? base,
      facets: sm.MOCK_SEARCH_FACETS,
      signedIn: opts.signedIn ?? false,
      preview,
      fixture: fixture('/search'),
    }),
  );

/** Visible text only (tags and attribute values removed), to prove a value is not shown. */
const visibleText = (h: string) => h.replace(/<[^>]*>/g, ' ');

describe('PUB-13 /search', () => {
  const ok: SearchPreview = {
    status: 'ok',
    items: sm.MOCK_SEARCH_ITEMS,
    nextCursor: 'n',
    total: null,
  };

  it('cards: type · paper title, highlighted snippet as <mark>, clean টাইপ and board ’year badges', () => {
    const h = page(ok);
    expect(h).toContain('বহুনির্বাচনি প্রশ্ন · পদার্থবিজ্ঞান ১ম পত্র');
    expect(h).toContain('<mark class="rounded-sm bg-brand-tint px-0.5 text-brand">নিউটনের</mark>');
    expect(h).toContain('গতির দ্বিতীয় সূত্র');
    expect(h).toContain('ঢাকা ’২৪');
    expect(h).toContain('+২');
    expect(h.match(/data-testid="search-result"/g)).toHaveLength(3);
    // The question code is in the link only, never a visible title.
    expect(h).toContain('href="/q/Q7K2M9Q"');
    expect(visibleText(h)).not.toContain('Q7K2M9Q');
  });

  it('guest: "২০+" when there is a next page (never an exact total); signed in: the total', () => {
    expect(page(ok)).toContain('২০+ ফলাফল');
    const signed = page({ ...ok, total: { n: 46, capped: false } }, { signedIn: true });
    expect(signed).toContain('৪৬টি ফলাফল');
    expect(page({ ...ok, total: { n: 1000, capped: true } }, { signedIn: true })).toContain(
      `${formatCount(1000, 'bn')}+ ফলাফল`,
    );
    expect(page(ok)).toContain(bn.student.board.loadMore);
  });

  it('active filters are removable pills, plus "সব মুছে ফেলো" that keeps the query', () => {
    const h = page(ok);
    expect(h).toContain('data-testid="filter-pills"');
    expect(h).toContain('aria-label="“পদার্থবিজ্ঞান” ফিল্টার সরাও"');
    // removing the subject keeps q, type and year
    expect(h).toContain(
      'href="/search?q=%E0%A6%A8%E0%A6%BF%E0%A6%89%E0%A6%9F%E0%A6%A8%E0%A7%87%E0%A6%B0+%E0%A6%B8%E0%A7%82%E0%A6%A4%E0%A7%8D%E0%A6%B0&amp;type=mcq&amp;yearFrom=2018"',
    );
    expect(h).toContain(S.clearAll);
    expect(h).toContain(F.yearSince.replace('{year}', '২০১৮'));
  });

  it('filters column: guests get no "আমার অবস্থা"; signed-in students do; never a bookmarked choice', () => {
    expect(page(ok)).not.toContain(F.my);
    const signed = page(ok, { signedIn: true });
    expect(signed).toContain(F.my);
    expect(signed).toContain(F.myWrong);
    expect(signed).not.toContain(bn.student.practice.bookmarks);
    // টাইপ choices appear once a chapter is chosen, with the clean name
    expect(signed).not.toContain(`>${F.topic}</label>`);
    const inChapter = page(ok, {
      signedIn: true,
      params: { q: 'বল', subject: 'physics', paper: '1st-paper', chapter: 'dynamics' },
    });
    expect(inChapter).toContain(`>${F.topic}</label>`);
    expect(inChapter).toContain('>প্রক্ষেপক গতি</option>');
    expect(inChapter).toContain('type="hidden" name="chapter" value="dynamics"');
  });

  it('states: start, loading, empty, validation copy, 429, offline, error', () => {
    expect(page({ status: 'idle' }, { params: {} })).toContain(S.start);
    expect(page({ status: 'loading' })).toContain(S.loading);
    expect(page({ status: 'ok', items: [], nextCursor: null, total: null })).toContain(S.empty);
    expect(page({ status: 'code', code: 'NO_LETTERS' }, { params: { q: '১২৩' } })).toContain(
      'শুধু সংখ্যা বা চিহ্ন দিয়ে খোঁজা যায় না',
    );
    const scope = page({ status: 'code', code: 'NEEDS_SCOPE' }, { params: { q: 'pH' } });
    expect(scope).toContain(S.errors.NEEDS_SCOPE);
    expect(scope).toContain(F.open);
    expect(page({ status: 'rateLimited' })).toContain(S.rateLimited);
    expect(page({ status: 'offline' })).toContain(S.offline);
    expect(page({ status: 'error' })).toContain(bn.system.error.title);
  });

  it('a malformed URL shows the reset message instead of searching', () => {
    const h = html(
      createElement(SearchPageView, {
        params: {},
        invalid: true,
        facets: sm.MOCK_SEARCH_FACETS,
        signedIn: false,
        fixture: fixture('/search'),
      }),
    );
    expect(h).toContain(S.errors.BAD_REQUEST);
  });

  it('N.7: the page HTML carries no answer, no result before the client fetch, and escapes snippet text', () => {
    const shell = html(
      createElement(SearchPageView, {
        params: base,
        facets: sm.MOCK_SEARCH_FACETS,
        signedIn: false,
        fixture: fixture('/search'),
      }),
    );
    expect(shell).not.toContain('data-testid="search-result"');
    const reveal = sm.REVEAL_MCQ;
    if (reveal.type !== 'MCQ') throw new Error('REVEAL_MCQ must be an MCQ reveal');
    for (const s of [reveal.explanation?.conceptHtml, reveal.explanation?.reasoningHtml])
      if (s && s.length > 8) expect(shell).not.toContain(s);
    expect(shell).not.toMatch(/correct|isCorrect|answerKey|explanation/i);

    const evil = page({
      status: 'ok',
      nextCursor: null,
      total: null,
      items: [
        { ...sm.MOCK_SEARCH_ITEMS[0]!, snippet: [{ text: '<img src=x onerror=1>', hit: true }] },
      ],
    });
    expect(evil).not.toContain('<img src=x');
    expect(evil).toContain('&lt;img src=x onerror=1&gt;');
  });
});

describe('every search form submits only search keys (strict URL schema)', () => {
  const names = (h: string) => [...h.matchAll(/\sname="([^"]+)"/g)].map((m) => m[1]);
  it('/search (filters column, sheet, query box) and the PUB-11 sheet and the open overlay', () => {
    const pages = [
      html(
        createElement(SearchPageView, {
          params: { ...base, paper: '1st-paper', chapter: 'dynamics', has: '1', my: 'wrong' },
          facets: sm.MOCK_SEARCH_FACETS,
          signedIn: true,
          preview: { status: 'ok', items: [], nextCursor: null, total: null, filtersOpen: true },
          fixture: fixture('/search'),
        }),
      ),
      html(
        createElement(HscChapterPageView, {
          page: sm.MOCK_HSC_CHAPTER,
          jsonLd: null,
          preview: { searchOpen: true },
          searchPreview: { open: true, recent: [] },
          fixture: fixture('/hsc/physics/1st-paper/dynamics'),
        }),
      ),
    ];
    for (const h of pages) {
      const found = names(h);
      expect(found.length).toBeGreaterThan(0);
      for (const n of found) expect(SEARCH_KEYS).toContain(n);
    }
  });
});

describe('OV-07 search overlay', () => {
  const chapter = (searchPreview: object) =>
    html(
      createElement(HscChapterPageView, {
        page: sm.MOCK_HSC_CHAPTER,
        jsonLd: null,
        preview: {},
        searchPreview,
        fixture: fixture('/hsc/physics/1st-paper/dynamics'),
      }),
    );

  it('closed: the top-bar icon is a plain link to /search (works without JavaScript)', () => {
    const h = chapter({});
    expect(h).toContain(`aria-label="${bn.student.topBar.search}"`);
    expect(h).toContain('href="/search"');
    expect(h).not.toContain('data-testid="search-overlay"');
  });

  it('open: GET form to /search, recent searches with "সব মুছে ফেলো", chapter scope as hidden fields', () => {
    const h = chapter({ open: true, recent: sm.MOCK_RECENT_SEARCHES });
    expect(h).toContain('data-testid="search-overlay"');
    expect(h).toContain('action="/search"');
    expect(h).toContain(S.recentTitle);
    expect(h).toContain(S.clearAll);
    for (const q of sm.MOCK_RECENT_SEARCHES) expect(h).toContain(q);
    expect(h).toContain(S.inScope);
    expect(h).toContain('type="hidden" name="chapter" value="dynamics"');
  });

  it('offline: submit disabled with "খুঁজতে নেট লাগবে"', () => {
    const h = chapter({ open: true, offline: true, recent: [] });
    expect(h).toContain(S.needsNet);
    expect(h).toMatch(/<button type="submit" disabled=""/);
  });
});

describe('টাইপ display rule on PUB-11 / PUB-12', () => {
  it('chapter chips and aside are numbered by position; the topic page heading and crumbs are clean', () => {
    const ch = html(
      createElement(HscChapterPageView, {
        page: sm.MOCK_HSC_CHAPTER,
        jsonLd: null,
        fixture: fixture('/hsc/physics/1st-paper/dynamics'),
      }),
    );
    expect(ch).toContain('টাইপ ১ · প্রক্ষেপক গতি');
    expect(ch).toContain('টাইপ ২ · বৃত্তাকার গতি');
    expect(ch).toContain(F.searchChapter);
    expect(ch).not.toContain('টপিক');

    const tp = html(
      createElement(HscChapterPageView, {
        page: sm.MOCK_HSC_TOPIC,
        jsonLd: null,
        fixture: fixture('/hsc/physics/1st-paper/dynamics/projectile'),
      }),
    );
    expect(tp).toContain('টাইপ: প্রক্ষেপক গতি');
    expect(tp).toContain(bn.student.hsc.practiceTopic);
    expect(tp).not.toContain('টপিক');
  });

  it('OV-08 from PUB-11: scope fixed, টাইপ choices clean, applies to /search', () => {
    const h = html(
      createElement(HscChapterPageView, {
        page: sm.MOCK_HSC_CHAPTER,
        jsonLd: null,
        preview: { searchOpen: true },
        fixture: fixture('/hsc/physics/1st-paper/dynamics'),
      }),
    );
    expect(h).toContain('data-testid="search-filters"');
    expect(h).toContain('type="hidden" name="subject" value="physics"');
    expect(h).toContain('type="hidden" name="chapter" value="dynamics"');
    expect(h).toContain('>প্রক্ষেপক গতি</option>');
    expect(h).toContain(F.moreOnSearch);
    expect(h).not.toContain(F.my);
  });
});
