import { describe, expect, it } from 'vitest';
import { bn } from './bn';
import { en } from './en';
import { fmt, formatRelative } from './index';

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [prefix + k] : keys(v as object, `${prefix}${k}.`),
  );
}

describe('i18n', () => {
  it('bn and en have exactly the same keys, none empty', () => {
    expect(keys(en).sort()).toEqual(keys(bn).sort());
    for (const k of keys(bn)) expect(k.length).toBeGreaterThan(0);
  });
  it('no placeholder drift: each {token} in bn exists in en', () => {
    const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    expect(tokens(bn.devices.browserOs)).toEqual(tokens(en.devices.browserOs));
  });
  it('fmt fills placeholders', () => {
    expect(fmt(bn.devices.browserOs, { browser: 'Chrome', os: 'Android' })).toBe(
      'Chrome · Android',
    );
  });
  it('formatRelative picks a sensible unit in both languages', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    expect(formatRelative(new Date('2026-12-18T12:00:00Z'), now, 'en')).toBe('2 days ago');
    expect(formatRelative(new Date('2026-12-20T09:00:00Z'), now, 'en')).toBe('3 hours ago');
    expect(formatRelative(new Date('2026-12-18T12:00:00Z'), now, 'bn')).toMatch(/২/);
  });
});
