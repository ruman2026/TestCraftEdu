import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import {
  questionPageSchema,
  toQuestionIslandProps,
  type QuestionPageDTO,
} from '@/dto/public/questions';
import type { RevealDTO } from '@/dto/student/reveal';
import type { RevealView } from '@/lib/reveal/outcome';
import { StudentShell } from '@/components/layout/student-shell';
import { studentCopyByLang } from './copy';
import { HomeScreen } from './home-screen';
import { QuestionAside, QuestionScreen, type QuestionScreenPreview } from './question-screen';

// PUB-01, PUB-07, OV-09, OV-10 rendered to HTML the way the server renders them (react-dom/server, no browser):
// Home entry rows for guests vs signed-in students, and every reveal UI state (DESIGN_SYSTEM §4.4.1).

const copy = studentCopyByLang();
const shell = (children: ReactNode, lang: 'bn' | 'en' = 'bn', pathname = '/', aside?: ReactNode) =>
  renderToStaticMarkup(createElement(StudentShell, { copy, lang, pathname, aside, children }));

const BOARDS = [
  { slug: 'dhaka', nameBn: 'ঢাকা', nameEn: 'Dhaka' },
  { slug: 'all-boards', nameBn: 'সকল বোর্ড', nameEn: 'All boards' },
];
const home = (signedIn: boolean, boards = BOARDS, lang: 'bn' | 'en' = 'bn') =>
  shell(createElement(HomeScreen, { boards, preview: { signedIn } }), lang);

describe('PUB-01 Home', () => {
  it('guest: the three entry rows, no "আমার ভুলগুলো", live board chips', () => {
    const html = home(false);
    expect(html).toContain(bn.student.home.tagline);
    expect(html).toContain(bn.student.home.board);
    expect(html).toContain(bn.student.home.chapter);
    expect(html).toContain(bn.student.home.exams);
    expect(html).not.toContain(bn.student.home.mistakes);
    expect(html).not.toContain('/me/mistakes');
    expect(html).toContain('href="/board/dhaka"');
    expect(html).toContain('href="/board/all-boards"');
    expect(html).toContain('data-signed-in="false"');
  });

  it('signed in: adds "আমার ভুলগুলো" after the guest rows', () => {
    const html = home(true);
    expect(html).toContain(bn.student.home.mistakes);
    expect(html).toContain('href="/me/mistakes"');
    expect(html.indexOf(bn.student.home.exams)).toBeLessThan(
      html.indexOf(bn.student.home.mistakes),
    );
  });

  it('no published board papers: no empty chip section, the entry rows remain', () => {
    const html = home(false, []);
    expect(html).not.toContain(bn.student.home.boardsTitle);
    expect(html).toContain(bn.student.home.board);
  });

  it('English UI labels with the toggle, board names in English', () => {
    const html = home(false, BOARDS, 'en');
    expect(html).toContain(en.student.home.tagline);
    expect(html).toContain('Dhaka');
    expect(html).toContain(en.student.nav.practice);
  });

  it('shell: five bottom-nav destinations, Home marked current, search and language toggle', () => {
    const html = home(false);
    for (const href of ['/', '/board', '/practice', '/exams', '/me'])
      expect(html).toContain(`href="${href}"`);
    expect(html).toMatch(/aria-current="page"[^>]*>.*?হোম/);
    expect(html).toContain(`aria-label="${bn.student.topBar.search}"`);
    expect(html).toContain(bn.student.topBar.switchLang);
  });
});

const SECRET = 'LEAK-MARKER';
const PAGE: QuestionPageDTO = questionPageSchema.parse({
  question: {
    publicCode: 'Q7K2M9P',
    type: 'MCQ',
    language: 'BN',
    versionNo: 1,
    stemHtml: '<p>নিচের কোনটি ভেক্টর রাশি?</p>',
    mcqFormat: 'STANDARD',
    difficulty: null,
    marks: 1,
    stimulus: null,
    stimulusOrder: null,
    options: ['কাজ', 'ক্ষমতা', 'সরণ', 'শক্তি'].map((t, i) => ({
      position: i + 1,
      bodyHtml: `<p>${t}</p>`,
    })),
    subQuestions: [],
  },
  appearances: [
    {
      bodySlug: 'dhaka',
      bodyNameBn: 'ঢাকা',
      isAllBoards: false,
      year: 2025,
      subjectSlug: 'physics',
      subjectNameBn: 'পদার্থবিজ্ঞান',
      paperSlug: 'p1',
      paperNameBn: 'প্রথম পত্র',
      section: 'MCQ',
      questionNumberLabel: '7',
      marks: null,
    },
  ],
  stimulusSiblings: [],
  chapter: null,
  variations: [],
});
const CQ_PAGE: QuestionPageDTO = questionPageSchema.parse({
  ...PAGE,
  question: {
    ...PAGE.question,
    type: 'CQ',
    mcqFormat: null,
    options: [],
    subQuestions: (['KA', 'KHA', 'GA', 'GHA'] as const).map((label, i) => ({
      label,
      position: i + 1,
      promptHtml: `<p>উপপ্রশ্ন ${i + 1}</p>`,
      marks: i + 1,
    })),
  },
});
const REVEAL_MCQ: RevealDTO = {
  type: 'MCQ',
  publicCode: 'Q7K2M9P',
  versionNo: 1,
  correctPosition: 3,
  explanation: {
    tier: 1,
    conceptHtml: `<p>${SECRET}-CONCEPT</p>`,
    reasoningHtml: null,
    misconceptionHtml: null,
  },
  optionNotes: [{ position: 1, noteHtml: `<p>${SECRET}-NOTE</p>` }],
  aiAssisted: true,
};
const REVEAL_CQ: RevealDTO = {
  type: 'CQ',
  publicCode: 'Q7K2M9P',
  versionNo: 1,
  answers: (['KA', 'KHA', 'GA', 'GHA'] as const).map((label, i) => ({
    label,
    position: i + 1,
    answerHtml: `<p>${SECRET}-CQ-${label}</p>`,
  })),
  aiAssisted: false,
};

const q = (preview: QuestionScreenPreview, page = PAGE) => {
  const props = toQuestionIslandProps(page);
  return shell(
    createElement(QuestionScreen, { page: props.screen, preview }),
    'bn',
    `/q/${page.question.publicCode}`,
    createElement(QuestionAside, { aside: props.aside }),
  );
};
const view = (v: RevealView, extra: Omit<QuestionScreenPreview, 'view'> = {}) =>
  q({ view: v, ...extra });
const Q = bn.student.question;

describe('PUB-07 reveal UI states', () => {
  it('idle: stem, options, "উত্তর দেখো" and Appeared-in; no answer anywhere in the HTML', () => {
    const html = view({ kind: 'idle' });
    expect(html).toContain('নিচের কোনটি ভেক্টর রাশি?');
    expect(html).toContain(Q.reveal);
    expect(html).toContain('ক্ষমতা');
    expect(html).toContain('data-testid="appeared-in"');
    expect(html).not.toContain('data-correct');
    expect(html).not.toContain(SECRET);
    expect(html).not.toContain('data-testid="revealed"');
  });

  it('heading: board context instead of the raw code; the code only as a small reference', () => {
    const html = view({ kind: 'idle' });
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '';
    expect(h1).toBe('ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান প্রথম পত্র');
    expect(h1).not.toContain('Q7K2M9P');
    expect(html).toMatch(/data-testid="question-code"[^>]*>কোড: Q7K2M9P</);
  });

  it('200 MCQ: the correct option marked with icon and text, the three tabs, the Q14 note', () => {
    const html = view({ kind: 'revealed', data: REVEAL_MCQ });
    expect(html.match(/data-correct="true"/g)).toHaveLength(1);
    expect(html).toMatch(/data-correct="true"[\s\S]*?সরণ[\s\S]*?সঠিক উত্তর/);
    expect(html).toContain(`${SECRET}-CONCEPT`);
    expect(html).toContain(Q.tabWhy);
    expect(html).toContain(Q.tabOthers);
    expect(html).toContain(Q.tabWhere);
    expect(html).toContain(Q.aiNote);
    expect(html).not.toContain(`>${Q.reveal}<`); // the reveal button is gone
  });

  it('200 MCQ with no explanation: "ব্যাখ্যা শীঘ্রই আসছে", no others tab, no AI note', () => {
    const html = view({
      kind: 'revealed',
      data: { ...REVEAL_MCQ, explanation: null, optionNotes: [], aiAssisted: false },
    });
    expect(html).toContain(Q.whySoon);
    expect(html).not.toContain(Q.tabOthers);
    expect(html).not.toContain(Q.aiNote);
  });

  it('200 CQ: the opened parts show their answers, the others stay closed', () => {
    const html = q({ view: { kind: 'revealed', data: REVEAL_CQ }, cqOpen: ['KA', 'GA'] }, CQ_PAGE);
    expect(html).toContain(`${SECRET}-CQ-KA`);
    expect(html).toContain(`${SECRET}-CQ-GA`);
    expect(html).not.toContain(`${SECRET}-CQ-KHA`);
    expect(html).not.toContain(`${SECRET}-CQ-GHA`);
  });

  it('CQ before reveal: each part has its own "উত্তর দেখো" and no answer', () => {
    const html = q({ view: { kind: 'idle' } }, CQ_PAGE);
    expect(html.match(new RegExp(Q.reveal, 'g'))).toHaveLength(4);
    expect(html).not.toContain(SECRET);
  });

  it('401 LOGIN_REQUIRED: the OV-10 login sheet (Google primary, email, later)', () => {
    const html = q({ view: { kind: 'login-required' } }, CQ_PAGE);
    expect(html).toContain('data-testid="sheet-login-required"');
    expect(html).toContain(bn.student.loginPrompt.title);
    expect(html).toContain(bn.student.sheet.google);
    expect(html).toContain(bn.student.sheet.email);
    expect(html).toContain(bn.student.sheet.later);
    expect(html).toContain(`/login?next=${encodeURIComponent('/q/Q7K2M9P?reveal=mcq')}`);
  });

  it('409 IN_EXAM: the inline lock notice replaces the reveal button, no sheet', () => {
    const html = view({ kind: 'in-exam' });
    expect(html).toContain('data-testid="in-exam"');
    expect(html).toContain(Q.inExam);
    expect(html).toContain(Q.backToExam);
    expect(html).not.toContain(`>${Q.reveal}<`);
    expect(html).not.toContain('<dialog');
  });

  it('429 GUEST_LIMIT_REACHED: the OV-09 guest-limit sheet', () => {
    const html = view({ kind: 'guest-limit' });
    expect(html).toContain('data-testid="sheet-guest-limit"');
    expect(html).toContain(bn.student.guestLimit.title);
    expect(html).toContain(bn.student.guestLimit.body);
    expect(html).toContain(bn.student.sheet.google);
  });

  it('429 RATE_LIMITED, error and a newer version: inline notices, no sheet', () => {
    expect(view({ kind: 'rate-limited' })).toContain(bn.common.rateLimited);
    const err = view({ kind: 'error' });
    expect(err).toContain(bn.system.error.title);
    expect(err).toContain(bn.common.retry);
    expect(view({ kind: 'changed' })).toContain(Q.changed);
    expect(view({ kind: 'error' })).not.toContain('<dialog');
  });

  it('offline: the reveal button is disabled and says why', () => {
    const html = view({ kind: 'idle' }, { offline: true });
    expect(html).toContain(Q.needsNet);
    const button =
      html.match(/<button[^>]*aria-describedby="reveal-offline-Q7K2M9P"[^>]*>/)?.[0] ?? '';
    expect(button).toContain('disabled=""');
  });

  it('loading: the button keeps its width and shows the loading label', () => {
    const html = view({ kind: 'loading' });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain(bn.common.working);
  });
});
