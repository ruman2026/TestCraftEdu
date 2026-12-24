import { describe, expect, it } from 'vitest';
import { activeTab, STUDENT_TABS } from './student-nav';
import { parseUiLang, uiLangCookie } from './ui-lang';

describe('student navigation (K.1, DESIGN_SYSTEM §3.2)', () => {
  it('has exactly the five K.1 destinations on the UI_PAGE_INVENTORY routes', () => {
    expect(STUDENT_TABS.map((t) => [t.key, t.href])).toEqual([
      ['home', '/'],
      ['board', '/board'],
      ['practice', '/practice'],
      ['exams', '/exams'],
      ['me', '/me'],
    ]);
  });

  it('marks the tab that owns a path', () => {
    expect(activeTab('/')).toBe('home');
    expect(activeTab('/board/dhaka/2025')).toBe('board');
    expect(activeTab('/practice/session')).toBe('practice');
    expect(activeTab('/hsc/physics/p1')).toBe('practice');
    expect(activeTab('/exams/attempt/x')).toBe('exams');
    expect(activeTab('/me/mistakes')).toBe('me');
  });

  it('marks none for a question page, a lookalike prefix or no path', () => {
    expect(activeTab('/q/Q7K2M9P')).toBeNull();
    expect(activeTab('/boardroom')).toBeNull();
    expect(activeTab('/meow')).toBeNull();
    expect(activeTab(null)).toBeNull();
  });
});

describe('interface language preference (C.14)', () => {
  it('is Bengali unless the cookie says English', () => {
    expect(parseUiLang(undefined)).toBe('bn');
    expect(parseUiLang('a=1; ui_lang=en; b=2')).toBe('en');
    expect(parseUiLang('ui_lang=fr')).toBe('bn');
    expect(parseUiLang('x_ui_lang=en')).toBe('bn');
  });

  it('writes a year-long, site-wide, lax cookie', () => {
    expect(uiLangCookie('en')).toBe('ui_lang=en; Path=/; Max-Age=31536000; SameSite=Lax');
  });
});
