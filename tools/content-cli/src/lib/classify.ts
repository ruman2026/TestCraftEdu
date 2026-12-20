import { digitsToAscii } from '@hsc/content-format';

type Rec = Record<string, unknown>;

/** Every rich string of a record, for scans. */
export function allText(rec: Rec): string[] {
  const out: string[] = [];
  const push = (v: unknown) => typeof v === 'string' && out.push(v);
  push(rec['stem']);
  for (const o of (rec['options'] as Rec[] | undefined) ?? []) push(o['text']);
  const ex = rec['explanation'] as Rec | undefined;
  if (ex) {
    push(ex['concept']);
    push(ex['reasoning']);
    push(ex['misconception']);
    for (const n of (ex['optionNotes'] as unknown[] | undefined) ?? []) push(n);
  }
  for (const s of (rec['subQuestions'] as Rec[] | undefined) ?? []) {
    push(s['prompt']);
    push((s['answer'] as Rec | undefined)?.['text']);
  }
  return out;
}

export function isChemistry(rec: Rec): boolean {
  const subj = ((rec['mappings'] as Rec[] | undefined) ?? []).some((m) => m['subject'] === 'CHEM');
  return subj || allText(rec).some((t) => t.includes('\\ce{'));
}

/** Calculation or chemistry: eligible for `--double` (F.3) and the 10% Green sample (F.8). */
export function isCalcOrChem(rec: Rec, solvedNumeric: boolean): boolean {
  return isChemistry(rec) || solvedNumeric;
}

const SCI = /(-?\d+(?:\.\d+)?)\s*(?:\\times|×|x|\*)\s*10\s*\^\s*\{?\s*(-?\d+)\s*\}?/;
const PLAIN = /-?\d+(?:\.\d+)?/;

/** First number in a text (Bengali digits ok; `a × 10^b` understood). */
export function firstNumber(text: string): number | null {
  const t = digitsToAscii(text).replace(/(\d),(\d{3})/g, '$1$2');
  const sci = SCI.exec(t);
  if (sci) return Number(sci[1]) * 10 ** Number(sci[2]);
  const m = PLAIN.exec(t);
  return m ? Number(m[0]) : null;
}

export function allNumbers(text: string): number[] {
  const t = digitsToAscii(text).replace(/(\d),(\d{3})/g, '$1$2');
  const out: number[] = [];
  const sciRe = new RegExp(SCI.source, 'g');
  for (const m of t.matchAll(sciRe)) out.push(Number(m[1]) * 10 ** Number(m[2]));
  for (const m of t.replace(sciRe, ' ').matchAll(new RegExp(PLAIN.source, 'g')))
    out.push(Number(m[0]));
  return out;
}

export function sameNumber(a: number, b: number, rel = 1e-2): boolean {
  if (a === b) return true;
  return Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b));
}
