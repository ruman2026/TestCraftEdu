import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { StudentShell } from '@/components/layout/student-shell';
import { parseStatusCodes, statusResponseSchema } from '@/dto/student/personal';
import { parsePracticeQuery, practiceHref, sourceHref } from '@/dto/student/practice-session';
import { sessionOutcome } from '@/lib/practice/outcome';
import * as sm from '@/preview/student-mocks';
import { studentCopyByLang } from './copy';
import { HomeStripsBody } from './home-strips';
import { PersonalListView } from './personal-list-views';
import { PracticeSessionPageView } from './practice-page-views';
import { PersonalStatusProvider, StatusDot, BookmarkButton } from './personal-status';
import { SettingsView } from './settings-views';
import { StudentCopyProvider } from './student-context';

// P2-S4 screens rendered the way the server renders them (react-dom/server, no browser): STU-11, STU-12, STU-15,
// OV-20, the Home strips and the status dots.

const P = bn.student.personal;
const html = (el: ReactNode) => renderToStaticMarkup(el as never);
const shell = (children: ReactNode) =>
  createElement(StudentShell, { copy: studentCopyByLang(), lang: 'bn', pathname: '/me', children });
const NOW = '2026-03-12T09:00:00.000Z';

describe('STU-12 Bookmarks', () => {
  it('shows count vs limit, the subject chips and the practice button; rows link to the question', () => {
    const h = html(
      shell(
        createElement(PersonalListView, {
          kind: 'bookmarks',
          initial: sm.MOCK_BOOKMARKS,
          now: NOW,
        }),
      ),
    );
    expect(h).toContain('১৮৭/২০০');
    expect(h).toContain(P.bookmarks.practice);
    expect(h).toContain('href="/practice/session?source=bookmarks"');
    expect(h).toContain('href="/q/Q7BKM01"');
    expect(h).toContain('data-testid="subject-chips"');
    expect(h).toContain(P.list.allSubjects);
    expect(h).not.toContain(P.bookmarks.limitReached);
  });
  it('at the limit it says so, without hiding what the student saved', () => {
    const h = html(
      shell(
        createElement(PersonalListView, {
          kind: 'bookmarks',
          initial: { ...sm.MOCK_BOOKMARKS, count: 200 },
          now: NOW,
        }),
      ),
    );
    expect(h).toContain('২০০/২০০');
    expect(h).toContain(P.bookmarks.limitReached);
    expect(h).toContain('href="/q/Q7BKM02"');
  });
  it('empty: the honest line and a way forward; no practice button', () => {
    const h = html(
      shell(
        createElement(PersonalListView, {
          kind: 'bookmarks',
          initial: { ...sm.MOCK_BOOKMARKS, items: [], count: 0 },
          now: NOW,
        }),
      ),
    );
    expect(h).toContain(P.bookmarks.empty);
    expect(h).not.toContain(P.bookmarks.practice);
  });
  it('a subject filter keeps the practice session inside that subject', () => {
    const h = html(
      shell(
        createElement(PersonalListView, {
          kind: 'bookmarks',
          initial: sm.MOCK_BOOKMARKS,
          subject: 'physics',
          now: NOW,
        }),
      ),
    );
    expect(h).toContain('href="/practice/session?source=bookmarks&amp;subject=physics"');
  });
});

describe('STU-11 My Mistakes', () => {
  it('rows show times wrong and the last wrong day (Asia/Dhaka), "সরাও", and the practice button', () => {
    const h = html(
      shell(
        createElement(PersonalListView, { kind: 'mistakes', initial: sm.MOCK_MISTAKES, now: NOW }),
      ),
    );
    expect(h).toContain('৩ বার ভুল');
    expect(h).toContain('গতকাল');
    expect(h).toContain(P.mistakes.remove);
    expect(h).toContain(P.mistakes.practice);
    expect(h).toContain('href="/practice/session?source=mistakes"');
    expect(h).toContain('৩৪টি ভুল জমেছে');
  });
  it('the Undo toast and the empty state', () => {
    const t = html(
      shell(
        createElement(PersonalListView, {
          kind: 'mistakes',
          initial: sm.MOCK_MISTAKES,
          now: NOW,
          preview: { toast: true },
        }),
      ),
    );
    expect(t).toContain('data-testid="undo-toast"');
    expect(t).toContain(P.mistakes.undo);
    const e = html(
      shell(
        createElement(PersonalListView, {
          kind: 'mistakes',
          initial: { ...sm.MOCK_MISTAKES, items: [], count: 0 },
          now: NOW,
        }),
      ),
    );
    expect(e).toContain(P.mistakes.empty);
  });
});

describe('STU-15 Settings and OV-20', () => {
  const values = { displayName: 'রহিম', hscYear: 2026, dailyGoal: 30, uiLanguage: 'BN' as const };
  it('has the five rows: language, name, year, goal 10–200, devices link, delete', () => {
    const h = html(shell(createElement(SettingsView, { values })));
    expect(h).toContain(P.settings.language);
    expect(h).toContain('name="displayName"');
    expect(h).toContain('name="hscYear"');
    expect(h).toContain('name="dailyGoal"');
    expect(h).toContain('href="/me/devices"');
    expect(h).toContain(P.settings.deleteAccount);
    expect(h).not.toContain('role="dialog"');
  });
  it('OV-20 spells out the consequences', () => {
    const h = html(shell(createElement(SettingsView, { values, preview: { deleteOpen: true } })));
    expect(h).toContain(P.deleteDialog.title);
    expect(h).toContain('৩০ দিনের মধ্যে');
    expect(h).toContain(P.deleteDialog.confirm);
  });
});

describe('Home strips (PUB-01, client-side only)', () => {
  const body = (view: Parameters<typeof HomeStripsBody>[0]['view']) =>
    html(createElement(HomeStripsBody, { view, lang: 'bn', c: studentCopyByLang().bn }));
  it('resume card, goal ring with numbers, streak with the freeze note', () => {
    const h = body({ kind: 'ready', data: sm.MOCK_HOME_STRIPS });
    expect(h).toContain('href="/practice/session?source=chapter&amp;subject=physics');
    expect(h).toContain('ভেক্টর');
    expect(h).toContain('১৮ / ৩০');
    expect(h).toContain('৬ দিন');
    expect(h).toContain(P.home.streakFreeze);
  });
  it('loading and error states', () => {
    expect(body({ kind: 'loading' })).toContain('data-testid="home-strips-loading"');
    expect(body({ kind: 'error' })).toContain(P.home.error);
  });
});

describe('status dots and bookmark button: nothing personal in the server HTML', () => {
  const copy = studentCopyByLang();
  const wrap = (
    children: ReactNode,
    preview?: Parameters<typeof PersonalStatusProvider>[0]['preview'],
  ) =>
    html(
      createElement(StudentCopyProvider, {
        copy,
        lang: 'bn',
        children: createElement(PersonalStatusProvider, { codes: ['Q7K2M9P'], preview, children }),
      }),
    );
  it('before hydration (and for guests) there is no dot; the button is neutral', () => {
    const h = wrap(
      createElement(
        'div',
        null,
        createElement(StatusDot, { code: 'Q7K2M9P' }),
        createElement(BookmarkButton, { code: 'Q7K2M9P', signInNext: '/q/Q7K2M9P' }),
      ),
    );
    expect(h).not.toContain('data-testid="status-dot"');
    expect(h).toContain('aria-pressed="false"');
  });
  it('signed in: icon plus text for each of the three states', () => {
    for (const status of ['unseen', 'correct', 'wrong'] as const) {
      const h = wrap(createElement(StatusDot, { code: 'Q7K2M9P' }), {
        phase: 'ready',
        items: { Q7K2M9P: { status, bookmarked: false } },
      });
      expect(h).toContain(`data-status="${status}"`);
      expect(h).toContain(P.status[status]);
      expect(h).toContain('<svg');
    }
  });
});

describe('STU-02: bookmark state inside a practice session', () => {
  const data = sm.MOCK_PRACTICE_SESSION;
  const first = data.items[0]?.question.publicCode ?? '';
  const render = (personal: Parameters<typeof PersonalStatusProvider>[0]['preview']) =>
    html(
      createElement(PracticeSessionPageView, {
        source: { source: 'bookmarks' },
        seed: data.seed,
        signedIn: true,
        guestQuestionsPerDay: 10,
        preview: { view: { kind: 'ready', data }, personal },
        fixture: { lang: 'bn', pathname: '/practice/session' },
      }),
    );
  it('a bookmarked question shows as saved, an unsaved one does not', () => {
    const saved = render({
      phase: 'ready',
      items: { [first]: { status: 'unseen', bookmarked: true } },
    });
    expect(saved).toContain('aria-pressed="true"');
    expect(saved).toContain(P.bookmark.remove);
    const none = render({
      phase: 'ready',
      items: { [first]: { status: 'unseen', bookmarked: false } },
    });
    expect(none).toContain('aria-pressed="false"');
    expect(none).not.toContain('aria-pressed="true"');
  });
});

describe('contracts', () => {
  it('status request: 1..100 distinct public codes, nothing else', () => {
    expect(parseStatusCodes('Q7K2M9P,Q7K2M9Q')).toEqual(['Q7K2M9P', 'Q7K2M9Q']);
    expect(parseStatusCodes('Q7K2M9P,Q7K2M9P')).toEqual(['Q7K2M9P']);
    expect(parseStatusCodes(null)).toBeNull();
    expect(parseStatusCodes('')).toBeNull();
    expect(parseStatusCodes('bad code!')).toBeNull();
    expect(
      parseStatusCodes(
        Array.from({ length: 101 }, (_, i) => `Q7K2${String(i).padStart(3, '0')}`).join(','),
      ),
    ).toBeNull();
  });
  it('status response is strict: a chosen option or any extra field is rejected', () => {
    expect(
      statusResponseSchema.safeParse({
        items: { Q7K2M9P: { status: 'wrong', bookmarked: true, selected: 2 } },
      }).success,
    ).toBe(false);
    expect(statusResponseSchema.safeParse({ items: {}, extra: 1 }).success).toBe(false);
  });
  it('practice sources: mistakes and bookmarks, optional subject, round-trip and back links', () => {
    expect(practiceHref({ source: 'mistakes' })).toBe('/practice/session?source=mistakes');
    expect(practiceHref({ source: 'bookmarks', subject: 'physics' }, 'abc')).toBe(
      '/practice/session?source=bookmarks&subject=physics&seed=abc',
    );
    expect(parsePracticeQuery({ source: 'mistakes' })?.source).toEqual({ source: 'mistakes' });
    expect(parsePracticeQuery({ source: 'bookmarks', subject: 'Bad Slug' })).toBeNull();
    expect(parsePracticeQuery({ source: 'mistakes', extra: '1' })).toBeNull();
    expect(sourceHref({ source: 'mistakes' })).toBe('/me/mistakes');
    expect(sourceHref({ source: 'bookmarks', subject: 'physics' })).toBe(
      '/me/bookmarks?subject=physics',
    );
  });
  it('a 401 from the session API is the OV-10 view', () => {
    expect(sessionOutcome(401, { code: 'LOGIN_REQUIRED' }, 'r1')).toEqual({
      kind: 'login-required',
    });
  });
});
