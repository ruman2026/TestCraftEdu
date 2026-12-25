// Input normalisation for a manual bKash submission (PRD I.3 step 3). Students type on phones with Bengali keyboards,
// so digits arrive as ০-৯, numbers carry +88, spaces or dashes, and the transaction id arrives in any case.

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** ০-৯ -> 0-9 (also the Arabic-Indic digits some keyboards produce are left alone: they fail validation, not silently change). */
export function toLatinDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

const MSISDN = /^01[3-9][0-9]{8}$/;
const TRX = /^[A-Z0-9]{8,12}$/;

/** `+8801712345678`, `8801712345678`, `০১৭১২-৩৪৫৬৭৮` -> `01712345678`; null when it is not a bKash-style mobile number. */
export function normalizeMsisdn(input: string): string | null {
  let s = toLatinDigits(input.trim()).replace(/[\s\-().]/g, '');
  if (s.startsWith('+88')) s = s.slice(3);
  else if (s.startsWith('88') && s.length === 13) s = s.slice(2);
  return MSISDN.test(s) ? s : null;
}

/** Trim and uppercase; null unless 8-12 of A-Z / 0-9. */
export function normalizeTrxId(input: string): string | null {
  const s = input.trim().toUpperCase();
  return TRX.test(s) ? s : null;
}

/** Whole taka from "৪৯৯", "499", "499.00" or "৳ 499"; null for anything else (no fractions, no zero). */
export function normalizeAmountBdt(input: string | number): number | null {
  if (typeof input === 'number') return Number.isInteger(input) && input > 0 ? input : null;
  const s = toLatinDigits(input)
    .replace(/[\s৳,]/g, '')
    .replace(/\.0+$/, '');
  if (!/^[0-9]{1,7}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}
