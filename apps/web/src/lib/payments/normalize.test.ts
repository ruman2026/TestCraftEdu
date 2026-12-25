import { describe, expect, it } from 'vitest';
import { normalizeAmountBdt, normalizeMsisdn, normalizeTrxId, toLatinDigits } from './normalize';

// PRD I.3 step 3: Bengali digits, +88, spaces and dashes on the sender number; uppercase and trim on the trxId.
describe('normalizeMsisdn', () => {
  it.each([
    ['01712345678', '01712345678'],
    ['+8801712345678', '01712345678'],
    ['8801712345678', '01712345678'],
    ['০১৭১২৩৪৫৬৭৮', '01712345678'],
    ['+৮৮০১৭১২-৩৪৫ ৬৭৮', '01712345678'],
    ['  01912 345678 ', '01912345678'],
  ])('%s -> %s', (input, out) => expect(normalizeMsisdn(input)).toBe(out));

  it.each([
    '01212345678',
    '0171234567',
    '017123456789',
    'abc',
    '',
    '+8801112345678',
    '88017123456',
  ])('rejects %s', (input) => expect(normalizeMsisdn(input)).toBeNull());
});

describe('normalizeTrxId', () => {
  it('uppercases and trims', () => expect(normalizeTrxId('  9bh2kx4lq1 ')).toBe('9BH2KX4LQ1'));
  it.each(['SHORT', 'ABCDEFGHIJKLM', 'ABC-DEFGH1', 'ট্রানজেকশন', ''])('rejects %s', (input) =>
    expect(normalizeTrxId(input)).toBeNull(),
  );
  it('accepts 8 and 12 characters', () => {
    expect(normalizeTrxId('A1B2C3D4')).toBe('A1B2C3D4');
    expect(normalizeTrxId('A1B2C3D4E5F6')).toBe('A1B2C3D4E5F6');
  });
});

describe('normalizeAmountBdt', () => {
  it.each([
    ['৪৯৯', 499],
    ['499', 499],
    ['499.00', 499],
    ['৳ 499', 499],
    [499, 499],
  ])('%s -> %s', (input, out) => expect(normalizeAmountBdt(input)).toBe(out));
  it.each(['0', '-5', '49.5', 'abc', '', 0, 1.5, -1])('rejects %s', (input) =>
    expect(normalizeAmountBdt(input)).toBeNull(),
  );
});

it('toLatinDigits only touches Bengali digits', () => expect(toLatinDigits('০৯ab১')).toBe('09ab1'));
