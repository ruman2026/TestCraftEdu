import { describe, expect, it } from 'vitest';
import { csvCell, csvRow } from './audit';
import { maskEmail, userSearchWhere } from './users';

describe('maskEmail (PRD L.9)', () => {
  it('keeps two characters of a normal local part and the whole domain', () => {
    expect(maskEmail('rafi@gmail.com')).toBe('ra•••@gmail.com');
    expect(maskEmail('rafi.ahmed+tag@example.co.uk')).toBe('ra•••@example.co.uk');
  });
  it('never reveals a whole short address', () => {
    expect(maskEmail('ab@x.com')).toBe('a•••@x.com');
    expect(maskEmail('a@x.com')).toBe('a•••@x.com');
  });
  it('handles a value that is not an address', () => {
    expect(maskEmail('nope')).toBe('•••');
    expect(maskEmail('@x.com')).toBe('•••');
    expect(maskEmail('')).toBe('•••');
  });
  it('splits at the LAST @ (a quoted local part may contain one)', () => {
    expect(maskEmail('"a@b"@example.com')).toBe('"a•••@example.com');
  });
});

describe('userSearchWhere', () => {
  it('searches email and name, and adds the reference code only for a 6-character token', () => {
    const w = userSearchWhere('rafi');
    expect(w.OR).toHaveLength(2);
    const ref = userSearchWhere('k7m2px');
    expect(ref.OR).toHaveLength(3);
    expect(JSON.stringify(ref)).toContain('K7M2PX');
  });
});

describe('csvCell (OWASP CSV injection, RFC 4180)', () => {
  it('neutralises cells a spreadsheet would run as formulas', () => {
    for (const bad of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tx', '\rx'])
      expect(csvCell(bad).replace(/^"/, '')).toMatch(/^'/);
  });
  it('quotes commas, quotes and newlines; doubles quotes; leaves plain text alone', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('l1\nl2')).toBe('"l1\nl2"');
    expect(csvCell('বাংলা')).toBe('বাংলা');
  });
  it('writes null / undefined as an empty cell and objects as JSON', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
    expect(csvRow(['x', null, 3])).toBe('x,,3\r\n');
  });
});
