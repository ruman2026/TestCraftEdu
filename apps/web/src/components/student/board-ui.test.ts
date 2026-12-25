import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import * as sm from '@/preview/student-mocks';
import { StudentShell } from '@/components/layout/student-shell';
import {
  BoardChooserPageView,
  BoardPaperPageView,
  BoardPapersPageView,
  BoardSubjectsPageView,
  BoardYearsPageView,
} from './board-page-views';
import { studentCopyByLang } from './copy';
import { HomeScreen } from './home-screen';

// PUB-01 recent chips and PUB-02…PUB-06 rendered to HTML the way the server renders them (react-dom/server, no
// browser): the 4-tap links, honest empty states, printed numbers, whole passage blocks, the single-paper label.

const B = bn.student.board;
const html = (el: ReactNode) => renderToStaticMarkup(el as never);
const fixture = (pathname: string, lang: 'bn' | 'en' = 'bn') => ({ lang, pathname });
const count = (h: string, needle: string) => h.split(needle).length - 1;

describe('PUB-01 / PUB-02 recent chips (K.5)', () => {
  it('Home: recent papers as one-tap chips to the paper page, before the board chips', () => {
    const h = html(
      createElement(StudentShell, {
        copy: studentCopyByLang(),
        lang: 'bn',
        pathname: '/',
        children: createElement(HomeScreen, {
          boards: sm.MOCK_BOARDS,
          preview: { signedIn: false, recent: sm.MOCK_RECENT },
        }),
      }),
    );
    expect(h).toContain(B.recentTitle);
    expect(h).toContain('href="/board/dhaka/2025/physics/1st-paper/mcq"');
    expect(h).toContain('ঢাকা ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র');
    expect(h).toContain('যশোর ২০১৯ · তথ্য ও যোগাযোগ প্রযুক্তি');
    expect(h).not.toContain('একক পত্র');
    expect(h.indexOf(B.recentTitle)).toBeLessThan(h.indexOf(bn.student.home.boardsTitle));
  });

  it('no recent papers (and on the server): no recent section at all', () => {
    const h = html(
      createElement(BoardChooserPageView, {
        data: sm.MOCK_BOARD_CHOOSER,
        jsonLd: null,
        fixture: fixture('/board'),
      }),
    );
    expect(h).not.toContain(B.recentTitle);
    expect(h).not.toContain('data-testid="recent-papers"');
  });

  it('/board: recent first, then every board (nine + সকল বোর্ড) linking to its years (tap 1)', () => {
    const h = html(
      createElement(BoardChooserPageView, {
        data: sm.MOCK_BOARD_CHOOSER,
        jsonLd: null,
        recent: sm.MOCK_RECENT,
        fixture: fixture('/board'),
      }),
    );
    for (const b of sm.MOCK_BOARDS) expect(h).toContain(`href="/board/${b.slug}"`);
    expect(h).toContain('সকল বোর্ড');
    expect(h.indexOf('data-testid="recent-papers"')).toBeLessThan(
      h.indexOf('data-testid="board-chips"'),
    );
    expect(h).toMatch(/aria-current="page"[^>]*>বোর্ড প্রশ্ন/); // bottom nav / breadcrumb: this page
  });
});

describe('PUB-03…PUB-05 lists and honest empty states', () => {
  it('years newest first with paper counts, each a link (tap 2)', () => {
    const h = html(
      createElement(BoardYearsPageView, {
        data: sm.MOCK_BOARD_YEARS,
        jsonLd: null,
        fixture: fixture('/board/dhaka'),
      }),
    );
    expect(h).toContain('ঢাকা বোর্ড');
    expect(h.indexOf('/board/dhaka/2025')).toBeLessThan(h.indexOf('/board/dhaka/2023'));
    expect(h).toContain('৯টি পেপার');
    expect(h).not.toContain(B.noYears);
  });

  it('a board with no published papers says so and offers another board', () => {
    const h = html(
      createElement(BoardYearsPageView, {
        data: { ...sm.MOCK_BOARD_YEARS, items: [] },
        jsonLd: null,
        fixture: fixture('/board/dhaka'),
      }),
    );
    expect(h).toContain(B.noYears);
    expect(h).toMatch(/href="\/board"[^>]*>[^<]*অন্য বোর্ড দেখো/);
  });

  it('subjects with paper counts (tap 3); an empty year offers the year list', () => {
    const h = html(
      createElement(BoardSubjectsPageView, {
        data: sm.MOCK_BOARD_SUBJECTS,
        jsonLd: null,
        fixture: fixture('/board/dhaka/2025'),
      }),
    );
    expect(h).toContain('ঢাকা বোর্ড ২০২৫');
    expect(h).toContain('href="/board/dhaka/2025/physics"');
    expect(h).toContain('২টি পত্র');
    const empty = html(
      createElement(BoardSubjectsPageView, {
        data: { ...sm.MOCK_BOARD_SUBJECTS, items: [] },
        jsonLd: null,
        fixture: fixture('/board/dhaka/2025'),
      }),
    );
    expect(empty).toContain(B.noSubjects);
    expect(empty).toMatch(/href="\/board\/dhaka"[^>]*>[^<]*অন্য বছর দেখো/);
  });

  it('papers: straight to the MCQ section (tap 4); a missing paper is listed, not linked', () => {
    const h = html(
      createElement(BoardPapersPageView, {
        data: sm.MOCK_BOARD_PAPERS,
        jsonLd: null,
        fixture: fixture('/board/dhaka/2025/physics'),
      }),
    );
    expect(h).toContain('href="/board/dhaka/2025/physics/1st-paper/mcq"');
    expect(h).toContain('MCQ ২৫ · CQ ৮');
    expect(h).toContain(B.notAdded);
    expect(h).not.toContain('/board/dhaka/2025/physics/2nd-paper');
  });

  it('a one-paper subject: one row named after the subject, `single` in the URL, never "একক পত্র"', () => {
    const h = html(
      createElement(BoardPapersPageView, {
        data: sm.MOCK_BOARD_PAPERS_SINGLE,
        jsonLd: null,
        fixture: fixture('/board/jashore/2019/ict'),
      }),
    );
    expect(h).toContain('href="/board/jashore/2019/ict/single/mcq"');
    expect(h).not.toContain('একক পত্র');
  });
});

describe('PUB-06 board paper page', () => {
  const paper = (page = sm.MOCK_PAPER_PAGE, preview = {}, lang: 'bn' | 'en' = 'bn') =>
    html(
      createElement(BoardPaperPageView, {
        page,
        jsonLd: null,
        preview,
        fixture: fixture('/board/dhaka/2025/physics/1st-paper/mcq', lang),
      }),
    );

  it('heading, honest partial count, printed numbers linking to the question page', () => {
    const h = paper();
    expect(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]).toBe('ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র');
    expect(h).toContain('২৫টির মধ্যে ২৩টি প্রশ্ন আছে');
    for (const n of ['১', '২', '১২', '১৩', '১৪']) expect(h).toContain(`>প্রশ্ন ${n}<`);
    const first = sm.MOCK_PAPER_PAGE.items[0]?.question.publicCode as string;
    expect(h).toContain(`href="/q/${first}"`);
    // the public code is in URLs only: never in a heading or the top bar
    for (const i of sm.MOCK_PAPER_PAGE.items) {
      expect(h.match(/<h1[^>]*>[\s\S]*?<\/h1>/)?.[0]).not.toContain(i.question.publicCode);
      expect(h.match(/<header[\s\S]*?<\/header>/)?.[0]).not.toContain(i.question.publicCode);
      expect(h).not.toMatch(
        new RegExp(`<h2[^>]*>(?:(?!</h2>)[\\s\\S])*>${i.question.publicCode}<`),
      );
    }
    expect(h).toContain(`${bn.student.question.boardCount.replace('{n}', '২')}`);
  });

  it('keeps a passage block whole: the passage once, its range from printed numbers, members under it', () => {
    const h = paper();
    expect(count(h, 'data-testid="paper-passage"')).toBe(1);
    expect(count(h, 'data-testid="stimulus"')).toBe(1);
    expect(h).toContain('(প্রশ্ন ১২–১৪)');
    const passage = h.slice(h.indexOf('data-testid="paper-passage"'));
    expect(passage.indexOf('data-testid="stimulus"')).toBeLessThan(passage.indexOf('>প্রশ্ন ১২<'));
  });

  it('every MCQ has its own "উত্তর দেখো"; no answer anywhere before a tap', () => {
    const h = paper();
    expect(count(h, `>${bn.student.question.reveal}<`)).toBe(5);
    expect(h).not.toContain('data-correct');
    expect(h).not.toContain('data-testid="revealed"');
    for (const s of [sm.REVEAL_MCQ.type === 'MCQ' ? sm.REVEAL_MCQ.explanation?.conceptHtml : null])
      if (s) expect(h).not.toContain(s);
  });

  it('MCQ/CQ tabs are route links; practice opens a session, the exam is disabled with the reason', () => {
    const h = paper();
    expect(h).toMatch(/aria-current="page"[^>]*>MCQ ২৩</);
    expect(h).toContain('href="/board/dhaka/2025/physics/1st-paper/cq"');
    // P2-S2: the sticky primary action is a link to STU-02 for this paper section.
    expect(h).toContain(
      'href="/practice/session?source=paper&amp;body=dhaka&amp;year=2025&amp;subject=physics&amp;paper=1st-paper&amp;section=mcq"',
    );
    expect(h).toContain(`>${B.practice}<`);
    expect(h).toContain(B.examSoon);
    expect(h).toMatch(
      /<button[^>]*disabled=""[^>]*aria-describedby="paper-exam-soon"|<button[^>]*aria-describedby="paper-exam-soon"[^>]*disabled=""/,
    );
    expect(h).not.toContain('role="tab"');
  });

  it('"আরও দেখাও" when there is more; its loading and error states', () => {
    expect(paper()).toContain(`>${B.loadMore}<`);
    expect(paper(sm.MOCK_PAPER_PAGE, { loadingMore: true })).toContain('aria-busy="true"');
    expect(paper(sm.MOCK_PAPER_PAGE, { moreFailed: true })).toContain(bn.system.error.title);
    expect(paper(sm.MOCK_PAPER_CQ)).not.toContain(`>${B.loadMore}<`);
  });

  it('desktop jump list: one anchor per question on the page', () => {
    const h = paper();
    expect(h).toContain('data-testid="jump-list"');
    for (const i of sm.MOCK_PAPER_PAGE.items) {
      expect(h).toContain(`href="#q-${i.sortKey}"`);
      expect(h).toContain(`id="q-${i.sortKey}"`);
    }
  });

  it('CQ section: sub-question prompts, each with its own "উত্তর দেখো"', () => {
    const h = paper(sm.MOCK_PAPER_CQ);
    expect(h).toMatch(/aria-current="page"[^>]*>CQ ৮</);
    expect(count(h, `>${bn.student.question.reveal}<`)).toBeGreaterThanOrEqual(1);
    expect(h).toContain('data-testid="cq-KA"');
  });

  it('one-paper subject: never "একক পত্র" in the heading, crumbs, top bar or rows', () => {
    const h = paper(sm.MOCK_PAPER_SINGLE);
    expect(h).toContain('যশোর বোর্ড ২০১৯ · তথ্য ও যোগাযোগ প্রযুক্তি');
    expect(h).not.toContain('একক পত্র');
  });

  it('empty section: the honest line, a way out, and the tab to the section that has questions', () => {
    const h = paper(sm.MOCK_PAPER_EMPTY);
    expect(h).toContain(B.emptySection);
    expect(h).toMatch(/href="\/board\/dhaka"[^>]*>[^<]*অন্য বছর দেখো/);
    expect(h).toContain('href="/board/dhaka/2025/physics/1st-paper/mcq"');
    expect(h).toMatch(/aria-current="page"[^>]*>CQ ০</);
    expect(h).not.toContain('data-testid="paper-actions"');
  });

  it('English UI: labels switch, digits are Latin, content names stay as written', () => {
    const h = paper(sm.MOCK_PAPER_PAGE, {}, 'en');
    expect(h).toContain('23 of 25 questions available');
    expect(h).toContain('>Question 12<');
    expect(h).toContain(en.student.board.loadMore);
  });
});
