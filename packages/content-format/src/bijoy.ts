// Bijoy / ANSI Bengali detection (PRD E.9, QUESTION_DATA_FORMAT §4, N.4.1 fix #8).
// Bijoy text is plain ASCII plus a few Latin-1 symbols, so it can only be told apart from English by its
// signatures. The rule is deliberately conservative: a false error blocks a good row, a missed Bijoy field is
// caught by the human check and the CLI.

export type BijoyVerdict = 'NONE' | 'SUSPECTED' | 'DETECTED';

/** Characters Bijoy uses for Bengali vowel signs and conjuncts. The multiplication sign `×` is NOT one. */
const SIGNATURE_CHARS = '‡ˆ¨Š¯©';

/** Common Bijoy words (ASCII only). Only a hint: English text can contain a few of them. */
const BIJOY_TOKENS = ['Av', 'Ges', 'Avwg', 'nq', 'Gi', 'Zvi', 'wK', 'we'];

/**
 * Remove what is never Bengali text: `$$…$$`, `$…$`, `\ce{…}` (nested braces), numbers and ASCII units/symbols.
 * What is left is the prose a reader would see.
 */
export function stripNonProse(input: string): string {
  let s = input.replace(/\$\$[\s\S]*?\$\$/g, ' ').replace(/\$[^$\n]*\$/g, ' ');
  // \ce{...} with balanced braces
  for (;;) {
    const at = s.indexOf('\\ce{');
    if (at < 0) break;
    let depth = 0;
    let end = at + 3;
    for (; end < s.length; end++) {
      const ch = s[end];
      if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) break;
    }
    s = s.slice(0, at) + ' ' + s.slice(end + 1);
  }
  // image references and URLs are not prose
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/https?:\/\/\S+/g, ' ');
  // numbers with an optional ASCII unit (kg, m/s, mol L^-1, °C, %)
  s = s.replace(
    /[-+]?\d[\d.,]*(?:\s?(?:kg|mg|g|km|cm|mm|m|ms|s|N|J|W|Pa|V|A|mol|mL|L|K|Hz|eV|u|°C|°|%)\b(?:\s*[/^*-]\s*[a-zA-Z0-9-]{1,4})*)?/g,
    ' ',
  );
  return s;
}

function hasBengali(s: string): boolean {
  return /[\u0980-\u09FF]/.test(s);
}

/** A signature character with a Latin letter or another signature character right next to it. */
function signatureInsideWord(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const ch = s[i] as string;
    if (!SIGNATURE_CHARS.includes(ch)) continue;
    const prev = s[i - 1] ?? ' ';
    const next = s[i + 1] ?? ' ';
    const wordish = (c: string) => /[A-Za-z]/.test(c) || SIGNATURE_CHARS.includes(c);
    if (wordish(prev) || wordish(next)) return true;
  }
  return false;
}

/**
 * Verdict for one Bengali-language field.
 * - `NONE`: no Bijoy evidence, or the field holds real Bengali, math, numbers, units or English only.
 * - `DETECTED` (row error `BIJOY_DETECTED`): no Bengali letters remain after stripping math/numbers/units,
 *   and a signature character appears inside a word.
 * - `SUSPECTED` (warning `BIJOY_SUSPECTED`): no Bengali letters remain, no signature character, but at
 *   least two different common Bijoy words appear (ASCII Bijoy without special marks looks like English).
 */
export function detectBijoy(text: string): BijoyVerdict {
  const prose = stripNonProse(text);
  if (hasBengali(prose)) return 'NONE';
  if (signatureInsideWord(prose)) return 'DETECTED';
  const words = new Set(prose.split(/[^A-Za-z]+/).filter(Boolean));
  let hits = 0;
  for (const t of BIJOY_TOKENS) if (words.has(t)) hits++;
  return hits >= 2 ? 'SUSPECTED' : 'NONE';
}
