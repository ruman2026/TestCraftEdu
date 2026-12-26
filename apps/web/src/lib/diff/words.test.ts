import { describe, expect, it } from 'vitest';
import { diffWords } from './words';

const join = (s: { text: string }[]) => s.map((x) => x.text).join('');

describe('diffWords', () => {
  it('identical text has no changed run', () => {
    const d = diffWords('গতির সূত্র কী', 'গতির সূত্র কী');
    expect(d.a.every((s) => !s.changed)).toBe(true);
    expect(d.b.every((s) => !s.changed)).toBe(true);
  });

  it('marks the changed word on each side and restores both texts exactly', () => {
    const a = 'নিচের কোনটি ভেক্টর রাশি?';
    const b = 'নিচের কোনটি স্কেলার রাশি?';
    const d = diffWords(a, b);
    expect(join(d.a)).toBe(a);
    expect(join(d.b)).toBe(b);
    expect(d.a.filter((s) => s.changed).map((s) => s.text)).toEqual(['ভেক্টর']);
    expect(d.b.filter((s) => s.changed).map((s) => s.text)).toEqual(['স্কেলার']);
  });

  it('handles an insertion and an empty side', () => {
    const d = diffWords('a c', 'a b c');
    expect(d.b.filter((s) => s.changed).map((s) => s.text.trim())).toEqual(['b']);
    expect(diffWords('', 'x')).toEqual({ a: [], b: [{ text: 'x', changed: true }] });
  });

  it('falls back to "all changed" for very long input instead of building a huge table', () => {
    const long = Array.from({ length: 2000 }, (_, i) => `w${i}`).join(' ');
    const d = diffWords(long, `${long} extra`);
    expect(d.a).toEqual([{ text: long, changed: true }]);
  });
});
