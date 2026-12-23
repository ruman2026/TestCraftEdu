// Text normalization (PRD E.9). The server re-applies this on import and on every editor save; the CLI
// uses the same functions (CLAUDE.md: shared formatting lives here, never duplicated).

const ZWJ = '\u200D';
const ZWNJ = '\u200C';

/** Zero-width and control characters except newline, ZWJ and ZWNJ (those two affect Bengali rendering). */
const STRIP_CONTROL =
  // eslint-disable-next-line no-control-regex -- intentional: this is the control-character list E.9 removes
  /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B\u2060\uFEFF\u00AD\u200E\u200F\u202A-\u202E]/g;

/**
 * E.9 steps: NFC, drop invisible/control characters (keep ZWJ/ZWNJ and newline), trim, collapse runs of
 * spaces, at most two consecutive newlines. Digits are stored as written.
 */
export function normalizeText(input: string): string {
  let s = input.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
  s = s.replace(STRIP_CONTROL, '');
  s = s
    .split('\n')
    .map((line) => line.replace(/ {2,}/g, ' ').trim())
    .join('\n');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Bengali digits ০–৯ to ASCII 0–9. */
export function digitsToAscii(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/** Leading labels such as `ক)`, `(a)`, `A.`, `(১)` are removed: the position carries the label (E.9). */
const OPTION_LABEL = /^\s*(?:\(\s*[কখগঘঙচa-fA-F১-৬1-6]\s*\)|[কখগঘঙচa-fA-F১-৬1-6]\s*[).।])\s*/u;
export function stripOptionLabel(text: string): string {
  return text.replace(OPTION_LABEL, '');
}

/** Math operators kept when stripping punctuation for hashing (E.7). */
const KEEP_OPERATORS = new Set([
  '+',
  '-',
  '−',
  '×',
  '÷',
  '=',
  '<',
  '>',
  '≤',
  '≥',
  '≠',
  '±',
  '^',
  '_',
  '/',
  '%',
  '*',
]);

/** Delimiters that change the meaning of math: `(-3, 3)` is not `[-3, 3]`. Kept only when asked (see below). */
const KEEP_DELIMITERS = new Set(['(', ')', '[', ']', '{', '}', '|']);

function stripPunctuation(s: string, keepDelimiters: boolean): string {
  return s.replace(/[\p{P}\p{S}]/gu, (ch) =>
    KEEP_OPERATORS.has(ch) || (keepDelimiters && KEEP_DELIMITERS.has(ch)) ? ch : ' ',
  );
}

/**
 * E.7 normalization for hashing: NFC → digits to ASCII → lowercase Latin → strip ZWJ/ZWNJ → collapse
 * whitespace → strip punctuation except math operators.
 *
 * `keepDelimiters` also keeps `( ) [ ] { } |`, so open and closed intervals stay distinct (`\left(…\right]` vs
 * `\left(…\right)`). The `OPTION_DUPLICATE` check uses it. `duplicateHash` does not (its values are frozen,
 * E.7), so its callers keep the default.
 */
export function normalizeForHash(input: string, opts: { keepDelimiters?: boolean } = {}): string {
  let s = input.normalize('NFC');
  s = digitsToAscii(s);
  s = s.replace(/[A-Z]+/g, (m) => m.toLowerCase());
  s = s.split(ZWJ).join('').split(ZWNJ).join('');
  s = stripPunctuation(s, opts.keepDelimiters ?? false);
  s = s.replace(/\s+/g, ' ').trim();
  // `( -3 3 )` and `(-3 3)` are the same option: spacing next to a kept delimiter carries no meaning
  return opts.keepDelimiters ? s.replace(/\s*([()[\]{}|])\s*/g, '$1') : s;
}

/** Plain tokens for KaTeX/mhchem source in `searchText` (`\frac{a}{b}` → `a b`). */
export function mathToTokens(expr: string): string {
  return expr
    .replace(/\\(?:text|mathrm|mathbf|mathit|ce)\s*\{([^{}]*)\}/g, ' $1 ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}^_\\]/g, ' ');
}

/** Replace `$$…$$`, `$…$` and `\ce{…}` by plain tokens. Source is the (already normalized) rich text. */
export function stripMathForSearch(source: string): string {
  return source
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, m: string) => ` ${mathToTokens(m)} `)
    .replace(/\$([^$\n]+?)\$/g, (_, m: string) => ` ${mathToTokens(m)} `)
    .replace(/\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (_, m: string) => ` ${m} `)
    .replace(/!\[[^\]]*\]\(asset:[^)]*\)/g, ' ');
}

/**
 * `searchText` (E.9): NFC → digits to ASCII → lowercase Latin → remove ZWJ/ZWNJ → KaTeX source to plain
 * tokens → strip punctuation → collapse spaces. Several fields are joined by the caller with a space.
 */
export function toSearchText(...fields: Array<string | null | undefined>): string {
  const joined = fields
    .filter((f): f is string => typeof f === 'string' && f.length > 0)
    .map((f) => stripMathForSearch(f.normalize('NFC')))
    .join(' ');
  let s = digitsToAscii(joined);
  s = s.replace(/[A-Z]+/g, (m) => m.toLowerCase());
  s = s.split(ZWJ).join('').split(ZWNJ).join('');
  s = stripPunctuation(s, false);
  return s.replace(/\s+/g, ' ').trim();
}
