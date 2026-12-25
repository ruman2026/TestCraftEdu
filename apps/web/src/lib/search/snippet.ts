import { digitsToAscii } from '@hsc/content-format';

// Search result snippet (PRD C.5: "a stem snippet with highlights"). Input is the plain-text stem (stemExcerpt: no
// markdown, formulas as "…") and the normalized query; output is a short window around the first match, split into
// parts flagged `hit`. Matching folds the text the same way search normalization does (Bengali digits → ASCII,
// Latin lowercase, ZWJ/ZWNJ ignored) while the parts keep the original characters.

export interface SnippetPart {
  text: string;
  hit: boolean;
}

const WINDOW = 160;
const LEAD = 50;
const ZW = new Set(['\u200C', '\u200D']);

/** Folded text plus, for each folded code unit, the index of the original character it came from. */
function fold(text: string): { folded: string; at: number[] } {
  let folded = '';
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (ZW.has(ch)) continue;
    const f = digitsToAscii(ch).toLowerCase();
    for (let k = 0; k < f.length; k++) at.push(i);
    folded += f;
  }
  return { folded, at };
}

/** Query terms to mark: every word of 2+ characters, longest first (so "সূত্র" wins over a shorter overlap). */
export function highlightTerms(normalizedQuery: string): string[] {
  const words = normalizedQuery.split(' ').filter((w) => [...w].length >= 2);
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, 8);
}

/** Non-overlapping [start, end) ranges of the terms in the original text. */
function ranges(text: string, terms: string[]): Array<[number, number]> {
  const { folded, at } = fold(text);
  const found: Array<[number, number]> = [];
  for (const term of terms) {
    let from = 0;
    while (found.length < 15) {
      const i = folded.indexOf(term, from);
      if (i < 0) break;
      const start = at[i] as number;
      const end = (at[i + term.length - 1] as number) + 1;
      if (!found.some(([s, e]) => start < e && end > s)) found.push([start, end]);
      from = i + term.length;
    }
  }
  return found.sort((a, b) => a[0] - b[0]);
}

export function buildSnippet(text: string, normalizedQuery: string | null): SnippetPart[] {
  const terms = normalizedQuery ? highlightTerms(normalizedQuery) : [];
  const all = terms.length ? ranges(text, terms) : [];
  // Window: from a little before the first match, cut at spaces; whole text when it is short.
  let start = 0;
  const first = all[0];
  if (text.length > WINDOW && first && first[0] > LEAD) {
    const sp = text.lastIndexOf(' ', first[0] - LEAD);
    start = sp > 0 ? sp + 1 : first[0] - LEAD;
  }
  let end = Math.min(text.length, start + WINDOW);
  if (end < text.length) {
    const sp = text.lastIndexOf(' ', end);
    if (sp > start + WINDOW / 2) end = sp;
  }
  const parts: SnippetPart[] = [];
  const push = (t: string, hit: boolean) => {
    if (t) parts.push({ text: t, hit });
  };
  if (start > 0) push('… ', false);
  let pos = start;
  for (const [s, e] of all) {
    if (e <= start || s >= end) continue;
    const cs = Math.max(s, start);
    const ce = Math.min(e, end);
    push(text.slice(pos, cs), false);
    push(text.slice(cs, ce), true);
    pos = ce;
  }
  push(text.slice(pos, end), false);
  if (end < text.length) push(' …', false);
  return parts;
}
