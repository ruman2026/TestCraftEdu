import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { StudentShell } from '@/components/layout/student-shell';
import * as dm from '@/preview/me-mocks';
import { studentCopyByLang } from './copy';
import { HomeView } from './home-screen';
import { MeView, ProgressView } from './me-views';
import { NoticesView } from './notices-view';

// P2-S7 screens rendered the way the server renders them (react-dom/server, no browser): STU-09, STU-10, STU-14 and the
// Home clean-up. Gate 1 (360 px + axe) runs the same elements through the preview gallery.

const T = bn.student;
const html = (el: ReactNode) => renderToStaticMarkup(el as never);
/** React escapes & in attribute values. */
const esc = (s: string | undefined) => (s ?? '').replaceAll('&', '&amp;');
const shell = (children: ReactNode, pathname = '/me') =>
  createElement(StudentShell, { copy: studentCopyByLang(), lang: 'bn', pathname, children });

describe('STU-09 /me', () => {
  it('shows every widget, the weakest chapter as the primary action, and the hub links', () => {
    const h = html(shell(createElement(MeView, { data: dm.MOCK_ME })));
    for (const id of ['goal-ring', 'streak', 'subject-bars', 'weak-list', 'me-exams', 'me-notice'])
      expect(h).toContain(`data-testid="${id}"`);
    expect(h).toContain(`${T.me.practice}: ${dm.MOCK_ME.weak[0]?.chapterNameBn}`);
    expect(h).toContain(`href="${esc(dm.MOCK_ME.weak[0]?.href)}"`);
    for (const href of [
      '/me/bookmarks',
      '/me/mistakes',
      '/me/reports',
      '/me/notices',
      '/me/settings',
      '/me/devices',
      '/me/progress/physics',
      '/exams/attempt/0190a000-0000-7000-8000-000000000e01/result',
    ])
      expect(h).toContain(`href="${href}"`);
  });

  it('weak is an icon plus a word, never colour alone', () => {
    const h = html(shell(createElement(MeView, { data: dm.MOCK_ME })));
    expect(h).toContain('data-testid="weak-badge"');
    expect(h).toContain(T.me.weakBadge);
    expect(h).toContain('role="meter"');
  });

  it('a new student sees 0% bars and the exact weak-chapter empty line', () => {
    const h = html(shell(createElement(MeView, { data: dm.MOCK_ME_EMPTY })));
    expect(T.me.weakEmpty).toBe('১০টা প্রশ্ন করলেই দুর্বল অধ্যায় দেখাবে');
    expect(h).toContain(T.me.weakEmpty);
    expect(h).not.toContain('data-testid="weak-list"');
    expect(h).toContain('aria-valuenow="0"');
    expect(h).toContain(T.me.examsEmpty);
    expect(h).not.toContain('data-testid="me-notice"');
  });

  it('has loading, error and offline states', () => {
    const state = (s: 'loading' | 'error' | 'offline') =>
      html(shell(createElement(MeView, { data: dm.MOCK_ME, preview: { state: s } })));
    expect(state('loading')).toContain('data-testid="me-loading"');
    expect(state('error')).toContain(T.me.failed);
    expect(state('offline')).toContain(T.me.offline);
  });

  it('never uses the old word for a topic: it is "টাইপ" in student copy', () => {
    const copy = JSON.stringify(T.me) + JSON.stringify(T.notices);
    expect(copy).not.toContain('টপিক');
  });
});

describe('STU-10 /me/progress/[subject]', () => {
  it('lists chapters with a bar, accuracy text, the weak tag and a practise link', () => {
    const h = html(
      shell(createElement(ProgressView, { data: dm.MOCK_PROGRESS }), '/me/progress/physics'),
    );
    expect(h).toContain('data-weak="true"');
    expect(h).toContain(T.me.weakBadge);
    expect(h).toContain('নির্ভুলতা ৫৫%');
    expect(h).toContain(T.me.accuracyNone);
    expect(h).toContain(T.me.noQuestions);
    expect(h).toContain(esc(dm.MOCK_PROGRESS.papers[0]?.chapters[0]?.href));
  });

  it('says so when nothing was answered in the subject', () => {
    const h = html(shell(createElement(ProgressView, { data: dm.MOCK_PROGRESS_EMPTY })));
    expect(h).toContain(T.me.progressEmpty);
    expect(h).toContain(T.me.progressEmptyAction);
  });
});

describe('STU-14 /me/notices', () => {
  it('lists pinned first with an unread dot AND word, and a read marker for read ones', () => {
    const h = html(shell(createElement(NoticesView, { data: dm.MOCK_NOTICES }), '/me/notices'));
    expect(h.indexOf(dm.MOCK_NOTICES.items[0]?.title ?? '?')).toBeLessThan(
      h.indexOf(dm.MOCK_NOTICES.items[1]?.title ?? '?'),
    );
    expect(h.match(/data-testid="notice-unread"/g)).toHaveLength(2);
    expect(h).toContain(T.notices.unread);
    expect(h).toContain(T.notices.pinned);
    expect(h).toContain(T.notices.read);
    expect(h).toContain('aria-expanded="false"');
  });

  it('honest empty state', () => {
    const h = html(shell(createElement(NoticesView, { data: { items: [], unread: 0 } })));
    expect(h).toContain('কোনো নোটিশ নেই');
  });
});

describe('Home clean-up (PUB-01)', () => {
  it('no longer carries the temporary Bookmarks and Settings rows', () => {
    const h = html(
      shell(
        createElement(HomeView, {
          c: studentCopyByLang().bn,
          lang: 'bn',
          boards: [],
          signedIn: true,
        }),
        '/',
      ),
    );
    expect(h).toContain('href="/me/mistakes"');
    expect(h).not.toContain('href="/me/bookmarks"');
    expect(h).not.toContain('href="/me/settings"');
  });
});
