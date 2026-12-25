import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { toQuestionIslandProps } from '@/dto/public/questions';
import * as sm from '@/preview/student-mocks';
import { StudentShell } from '@/components/layout/student-shell';
import { studentCopyByLang } from './copy';
import { PracticeHubPageView, PracticeSessionPageView } from './practice-page-views';
import { QuestionScreen } from './question-screen';

// STU-01, STU-02 and PUB-07 "চেক করো" rendered the way the server renders them (react-dom/server, no browser).

const P = bn.student.practice;
const html = (el: ReactNode) => renderToStaticMarkup(el as never);
const fixture = (pathname: string) => ({ lang: 'bn' as const, pathname });

/** Answer-bearing strings of the mock MCQ: they may appear only after a check. */
function answerStrings(): string[] {
  const r = sm.practiceResult(1);
  return [
    r.explanation?.conceptHtml,
    r.explanation?.reasoningHtml,
    r.explanation?.misconceptionHtml,
    ...r.optionNotes.map((n) => n.noteHtml),
  ].filter((s): s is string => !!s && s.length > 8);
}

describe('STU-01 /practice', () => {
  it('guest: quick rows open OV-10 (buttons, not links); chapters link to a chapter session', () => {
    const h = html(
      createElement(PracticeHubPageView, {
        data: sm.MOCK_PRACTICE_HUB_GUEST,
        fixture: fixture('/practice'),
      }),
    );
    expect(h).toContain(P.mistakes);
    expect(h).toContain(P.bookmarks);
    expect(h).toContain('data-testid="quick-mistakes"');
    expect(h).toContain(
      'href="/practice/session?source=chapter&amp;subject=physics&amp;paper=1st-paper&amp;chapter=vector"',
    );
    expect(h).not.toContain('তোমার '); // no completion for guests
    expect(h).not.toContain('source=mistakes'); // a guest's rows open OV-10, they are not links
  });

  it('a chapter with no questions is listed, not linked (C.2)', () => {
    const h = html(
      createElement(PracticeHubPageView, {
        data: sm.MOCK_PRACTICE_HUB,
        fixture: fixture('/practice'),
      }),
    );
    expect(h).toContain('কাজ, শক্তি ও ক্ষমতা');
    expect(h).not.toContain('chapter=work-energy');
    expect(h).toContain(P.noQuestions);
  });

  it('signed in: completion % per chapter and subject; quick rows open My Mistakes / Bookmarks practice', () => {
    const h = html(
      createElement(PracticeHubPageView, {
        data: sm.MOCK_PRACTICE_HUB,
        fixture: fixture('/practice'),
      }),
    );
    expect(h).toContain('তোমার ৬২%');
    expect(h).toContain('তোমার ২১%');
    expect(h).toContain('href="/practice/session?source=mistakes"');
    expect(h).toContain('href="/practice/session?source=bookmarks"');
    expect(h).not.toContain('data-testid="quick-mistakes"');
  });

  it('open sheet is OV-10 for practice', () => {
    const h = html(
      createElement(PracticeHubPageView, {
        data: sm.MOCK_PRACTICE_HUB_GUEST,
        previewSheet: true,
        fixture: fixture('/practice'),
      }),
    );
    expect(h).toContain('data-testid="sheet-login-practice"');
    expect(h).toContain(P.login.title);
  });

  it('empty: one honest line', () => {
    const h = html(
      createElement(PracticeHubPageView, {
        data: sm.MOCK_PRACTICE_HUB_EMPTY,
        fixture: fixture('/practice'),
      }),
    );
    expect(h).toContain(P.noSubjects);
  });
});

describe('STU-02 /practice/session', () => {
  const page = (preview?: Parameters<typeof PracticeSessionPageView>[0]['preview']) =>
    html(
      createElement(PracticeSessionPageView, {
        source: sm.MOCK_PRACTICE_SOURCE,
        seed: null,
        signedIn: true,
        guestQuestionsPerDay: 10,
        preview,
        fixture: fixture('/practice/session'),
      }),
    );

  it('the server HTML is the shell only: no question, no answer (N.7)', () => {
    const h = page();
    const q = sm.MOCK_PRACTICE_SESSION.items[0]!.question;
    expect(h).toContain('data-testid="practice-session"');
    expect(h).not.toContain(q.publicCode);
    expect(h).not.toContain(q.stemHtml);
    for (const s of answerStrings()) expect(h).not.toContain(s);
  });

  it('a question: progress, radios, check, explicit Previous / Next; no answer before check', () => {
    const h = page({ view: { kind: 'ready', data: sm.MOCK_PRACTICE_SESSION } });
    expect(h).toContain('১/৩');
    expect(h).toContain('role="radiogroup"');
    expect(h).toContain(P.check);
    expect(h).toContain('data-testid="practice-previous"');
    expect(h).toContain('data-testid="practice-next"');
    expect(h).not.toContain('data-testid="feedback-');
    for (const s of answerStrings()) expect(h).not.toContain(s);
  });

  it('after a wrong check: icon + text feedback and the why tabs', () => {
    const data = sm.MOCK_PRACTICE_SESSION;
    const code = data.items[0]!.question.publicCode;
    const h = page({
      view: { kind: 'ready', data },
      results: { [code]: { selected: 1, result: sm.practiceResult(1) } },
    });
    expect(h).toContain('data-testid="feedback-wrong"');
    expect(h).toContain(P.yourAnswer);
    expect(h).not.toContain(`>${P.check}<`);
  });

  it('a CQ: the reveal per part (sign-in for guests is the reveal API’s OV-10)', () => {
    const h = page({ view: { kind: 'ready', data: sm.MOCK_PRACTICE_SESSION }, index: 2 });
    expect(h).toContain('৩/৩');
    expect(h).toContain('data-testid="practice-finish"');
    expect(h).not.toContain('role="radiogroup"');
  });

  it('summary, empty, guest limit, error states', () => {
    const data = sm.MOCK_PRACTICE_SESSION;
    const code = data.items[0]!.question.publicCode;
    const summary = page({
      view: { kind: 'ready', data },
      finished: true,
      results: { [code]: { selected: 1, result: sm.practiceResult(1) } },
    });
    expect(summary).toContain('১টির মধ্যে ০টি ঠিক');
    expect(summary).toContain(P.restart);
    expect(summary).toContain('href="/hsc/physics/1st-paper/vector"');

    expect(page({ view: { kind: 'empty', data: { ...data, items: [] } } })).toContain(P.empty);
    const limit = page({ view: { kind: 'guest-limit' } });
    expect(limit).toContain(P.guestUsed);
    expect(limit).toContain('data-testid="sheet-guest-limit"');
    expect(page({ view: { kind: 'error', referenceId: 'ref12345' } })).toContain('ref12345');
  });
});

describe('PUB-07 signed in: "চেক করো" instead of the reveal', () => {
  const screen = (practicePreview: Parameters<typeof QuestionScreen>[0]['practicePreview']) => {
    const props = toQuestionIslandProps(sm.PAGE_MCQ);
    return html(
      createElement(StudentShell, {
        copy: studentCopyByLang(),
        lang: 'bn',
        pathname: `/q/${sm.PAGE_MCQ.question.publicCode}`,
        children: createElement(QuestionScreen, { page: props.screen, practicePreview }),
      }),
    );
  };

  it('idle: radios and check, no answer', () => {
    const h = screen({ view: { kind: 'idle' } });
    expect(h).toContain('role="radiogroup"');
    expect(h).toContain(P.check);
    expect(h).not.toContain(bn.student.question.reveal);
    for (const s of answerStrings()) expect(h).not.toContain(s);
  });

  it('checked: feedback and the Variations tab', () => {
    const r = sm.practiceResult(r0());
    const h = screen({ view: { kind: 'checked', data: r }, selected: r.correctPosition });
    expect(h).toContain('data-testid="feedback-correct"');
    expect(h).toContain(P.tabVariations);
  });
});

function r0() {
  return sm.practiceResult(1).correctPosition;
}
