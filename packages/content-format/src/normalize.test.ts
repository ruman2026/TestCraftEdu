import { describe, expect, it } from 'vitest';
import {
  digitsToAscii,
  normalizeForHash,
  normalizeText,
  stripOptionLabel,
  toSearchText,
} from './normalize';

describe('normalizeText (PRD E.9)', () => {
  it('gives য় and ড়/ঢ় one canonical form, so visually identical text is equal', () => {
    // U+09DF, U+09DC, U+09DD are composition exclusions: NFC keeps the base + nukta sequence for both inputs.
    const decomposed = '\u09AF\u09BC \u09A1\u09BC \u09A2\u09BC';
    const precomposed = '\u09DF \u09DC \u09DD';
    expect(normalizeText(precomposed)).toBe(decomposed);
    expect(normalizeText(decomposed)).toBe(decomposed);
  });
  it('keeps ZWJ/ZWNJ and newline, drops other zero-width and control characters', () => {
    expect(normalizeText('ক\u200Dষ\u200C\u200B\u00AD\uFEFFx\u0007\ny')).toBe('ক\u200Dষ\u200Cx\ny');
  });
  it('trims, collapses spaces and allows at most two consecutive newlines', () => {
    expect(normalizeText('  a   b \t c \r\n\r\n\r\n\r\n d  ')).toBe('a b c\n\nd');
  });
  it('stores digits as written', () => {
    expect(normalizeText('১২৩ 456')).toBe('১২৩ 456');
  });
});

describe('stripOptionLabel', () => {
  it.each([
    ['ক) সরণ', 'সরণ'],
    ['(a) velocity', 'velocity'],
    ['A. velocity', 'velocity'],
    ['খ. ত্বরণ', 'ত্বরণ'],
    ['(১) এক', 'এক'],
    ['সরণ', 'সরণ'],
    ['Acceleration', 'Acceleration'],
  ])('%s', (input, out) => expect(stripOptionLabel(input)).toBe(out));
});

describe('hash normalization (E.7) and searchText (E.9)', () => {
  it('maps Bengali digits, lowercases Latin and ignores ZWJ/ZWNJ and punctuation', () => {
    expect(digitsToAscii('২০২৫')).toBe('2025');
    expect(normalizeForHash('Ka\u200Dxx,  ২০২৫!')).toBe(normalizeForHash('kaxx 2025'));
  });
  it('keeps math operators when hashing', () => {
    expect(normalizeForHash('a + b = c')).toContain('+');
    expect(normalizeForHash('a × b')).toContain('×');
  });
  it('keepDelimiters keeps ( ) [ ] { } | so intervals and sets stay distinct; the default is unchanged', () => {
    const keep = (t: string) => normalizeForHash(t, { keepDelimiters: true });
    expect(keep('$(-3, 3)$')).not.toBe(keep('$[-3, 3]$'));
    expect(keep('$[0, 2]$')).not.toBe(keep('$(0, 2]$'));
    expect(keep('$\\{1, 2\\}$')).not.toBe(keep('$[1, 2]$'));
    expect(keep('$|x|$')).not.toBe(keep('$x$'));
    expect(keep('\\left(-\\infty, 1\\right]')).not.toBe(keep('\\left(-\\infty, 1\\right)'));
    expect(keep('$(-3,  3)$')).toBe(keep('$( -3, 3 )$')); // spacing is still ignored
    // default mode (duplicateHash) is untouched: brackets are punctuation
    expect(normalizeForHash('$(-3, 3)$')).toBe(normalizeForHash('$[-3, 3]$'));
  });
  it('searchText replaces KaTeX by plain tokens and treats digits and NFC variants alike', () => {
    expect(toSearchText('বল $\\frac{a}{b}$ ২')).toBe('বল a b 2');
    expect(toSearchText('pH মান')).toBe('ph মান');
    expect(toSearchText('য\u09BC')).toBe(toSearchText('\u09DF'.normalize('NFC')));
    expect(toSearchText('\\ce{H2O} ![ছবি](asset:abc)')).toBe('h2o');
  });
});
