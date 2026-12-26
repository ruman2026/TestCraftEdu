// Word-level diff for the version viewer (PRD J.4) and the duplicate queue (PRD J.7). A plain longest-common-
// subsequence over whitespace-separated tokens: no dependency, deterministic, and fast enough for the 20,000-character
// field limit (inputs above MAX_TOKENS fall back to "whole text changed" instead of an O(n*m) table).

export interface Seg {
  text: string;
  /** True when this run is absent from the other side. */
  changed: boolean;
}

const MAX_TOKENS = 1500;

/** Split into words and the whitespace between them, so joining the tokens restores the text exactly. */
function tokens(s: string): string[] {
  return s.match(/\s+|\S+/gu) ?? [];
}

function merge(segs: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const s of segs) {
    const last = out[out.length - 1];
    if (last && last.changed === s.changed) last.text += s.text;
    else out.push({ ...s });
  }
  return out;
}

/**
 * The two sides of a diff: `a` marks what the text lost, `b` what it gained. Joining either side's `text` gives back
 * that side's original string.
 */
export function diffWords(a: string, b: string): { a: Seg[]; b: Seg[] } {
  if (a === b)
    return { a: a ? [{ text: a, changed: false }] : [], b: b ? [{ text: b, changed: false }] : [] };
  const x = tokens(a);
  const y = tokens(b);
  if (x.length > MAX_TOKENS || y.length > MAX_TOKENS)
    return {
      a: a ? [{ text: a, changed: true }] : [],
      b: b ? [{ text: b, changed: true }] : [],
    };
  // lcs[i][j] = length of the LCS of x[i..] and y[j..]
  const lcs: number[][] = Array.from({ length: x.length + 1 }, () =>
    new Array<number>(y.length + 1).fill(0),
  );
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      lcs[i]![j] =
        x[i] === y[j]
          ? (lcs[i + 1]![j + 1] ?? 0) + 1
          : Math.max(lcs[i + 1]![j] ?? 0, lcs[i]![j + 1] ?? 0);
  const left: Seg[] = [];
  const right: Seg[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      left.push({ text: x[i]!, changed: false });
      right.push({ text: y[j]!, changed: false });
      i++;
      j++;
    } else if ((lcs[i + 1]![j] ?? 0) >= (lcs[i]![j + 1] ?? 0))
      left.push({ text: x[i++]!, changed: true });
    else right.push({ text: y[j++]!, changed: true });
  }
  while (i < x.length) left.push({ text: x[i++]!, changed: true });
  while (j < y.length) right.push({ text: y[j++]!, changed: true });
  return { a: merge(left), b: merge(right) };
}

/** True when the two sides differ at all (cheap check before building segments for a long list of fields). */
export const differs = (a: string, b: string): boolean => a !== b;
