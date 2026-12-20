import { normalizeForHash } from '@hsc/content-format';
import { readBatch, scratch, writeBatch, type Batch } from '../lib/batch';
import { allNumbers, firstNumber, sameNumber } from '../lib/classify';
import { RED_CODES, type TriageBlock } from '../lib/triage';
import type { CqSolve, McqSolve, SolveState } from './solve';

type Rec = Record<string, unknown>;
type Conf = 'HIGH' | 'MEDIUM' | 'LOW';

/** Codes this command owns; a re-run replaces exactly these. */
export const COMPARE_CODES: readonly string[] = [
  'NO_REFERENCE_KEY',
  'KEY_MISMATCH',
  'CALC_MISMATCH',
  'AI_LOW_CONFIDENCE',
  'DOUBLE_DISAGREE',
  'NOT_SOLVED',
  'CQ_SUBQ_DISAGREE',
  'CQ_CALC_MISMATCH',
  'CQ_ANSWER_UNREFERENCED',
];
/** Codes from other commands that stop a record being Green. */
const YELLOW_FROM_OTHERS = new Set(['LABEL_NORMALIZED', 'LINT_WARNING', 'LINT_ERROR']);
/** CQ_SUBQ_DISAGREE when fewer than this share of the AI's key facts appear in the supplied answer (F.6). */
export const CQ_FACT_THRESHOLD = 0.5;

const rank: Record<Conf, number> = { HIGH: 2, MEDIUM: 1, LOW: 0 };
const minConf = (...c: Conf[]): Conf => c.reduce((a, b) => (rank[b] < rank[a] ? b : a));

export interface Review {
  decision: 'CONFIRM' | 'FIX';
  by: string;
  at: string;
}

const squash = (s: string) => normalizeForHash(s).replace(/[\s\p{P}]+/gu, '');

function compareMcq(
  rec: Rec,
  solve: SolveState,
): { codes: string[]; aiRed: boolean; green: boolean; ai: McqSolve | undefined } {
  const ai = solve.mcq;
  const codes: string[] = [];
  if (!ai) return { codes: ['NOT_SOLVED'], aiRed: false, green: false, ai };
  const answer = rec['answer'] as { correctOption: number; keySource: string };
  const options = ((rec['options'] as Rec[]) ?? []).map((o) => String(o['text']));
  const solves: McqSolve[] = [ai, ...(solve.double ? [solve.double] : [])];
  const agree = solves.every((s) => s.answer === ai.answer);
  const conf = minConf(...solves.map((s) => s.confidence));
  const keyed = answer.keySource !== 'NONE'; // with NONE, correctOption is a placeholder and is NEVER read
  let aiRed = false;
  let green = false;

  // CALC_MISMATCH: the AI's recomputed number vs the number in the option it (or the book) selects
  const chosen = keyed ? answer.correctOption : ai.answer;
  const optNum = firstNumber(options[chosen - 1] ?? '');
  if (ai.numericResult != null && optNum != null && !sameNumber(ai.numericResult, optNum)) {
    codes.push('CALC_MISMATCH');
    aiRed = true;
  }

  if (keyed) {
    if (solves.some((s) => s.answer !== answer.correctOption)) {
      codes.push('KEY_MISMATCH');
      aiRed = true;
    } else {
      if (conf !== 'HIGH') codes.push('AI_LOW_CONFIDENCE');
      green = conf === 'HIGH' && !codes.includes('CALC_MISMATCH');
    }
  } else {
    codes.push('NO_REFERENCE_KEY');
    if (!agree) codes.push('DOUBLE_DISAGREE');
    if (conf === 'LOW') codes.push('AI_LOW_CONFIDENCE');
    // F.4: Yellow only with AI HIGH (and double agreement). Anything else, including MEDIUM, is Red until a human decides.
    if (!agree || conf !== 'HIGH') aiRed = true;
  }
  return { codes, aiRed, green, ai };
}

function compareCq(
  rec: Rec,
  solve: SolveState,
): { codes: string[]; aiRed: boolean; green: boolean } {
  const codes: string[] = [];
  let aiRed = false;
  let unsolved = false;
  let allAgree = true;
  const subs = (rec['subQuestions'] as Rec[]) ?? [];
  for (const sub of subs) {
    const ai: CqSolve | undefined = solve.cq?.find((c) => c.label === sub['label']);
    if (!ai) {
      unsolved = true;
      continue;
    }
    const ans = sub['answer'] as { text: string; sourceRef?: string | null } | undefined;
    if (!ans) continue; // CQ_SUBQ_MISSING_ANSWER is validate's (Red)
    if (!ans.sourceRef) codes.push('CQ_ANSWER_UNREFERENCED');
    const text = ans.text;
    if (ai.numericResult != null) {
      const nums = allNumbers(text);
      if (nums.length && !nums.some((n) => sameNumber(n, ai.numericResult as number))) {
        codes.push('CQ_CALC_MISMATCH');
        aiRed = true;
        allAgree = false;
        continue;
      }
    }
    if (ai.keyFacts.length) {
      const hay = squash(text);
      const found = ai.keyFacts.filter((f) => hay.includes(squash(f))).length;
      if (found / ai.keyFacts.length < CQ_FACT_THRESHOLD) {
        codes.push('CQ_SUBQ_DISAGREE');
        allAgree = false;
      }
    }
    if (ai.confidence !== 'HIGH') allAgree = false;
  }
  if (unsolved) codes.push('NOT_SOLVED');
  return { codes: [...new Set(codes)], aiRed, green: !unsolved && allAgree };
}

/** F.4 for one record. Mutates `triage`; keeps humanCheckedBy/At and every code another command owns. */
export function compareRecord(rec: Rec): 'GREEN' | 'YELLOW' | 'RED' | 'NOT_RUN' {
  const solve = scratch(rec)['solve'] as SolveState | undefined;
  const prev = (rec['triage'] as TriageBlock | undefined) ?? { status: 'NOT_RUN' as const };
  const kept = (prev.codes ?? []).filter((c) => !COMPARE_CODES.includes(c));
  if (!solve || (!solve.mcq && !solve.cq?.length) || solve.errors?.length) {
    rec['triage'] = { ...prev, codes: [...new Set([...kept, 'NOT_SOLVED'])] };
    // not solved: only deterministic reds can apply
    (rec['triage'] as TriageBlock).status = kept.some((c) => RED_CODES.has(c)) ? 'RED' : 'NOT_RUN';
    return (rec['triage'] as TriageBlock).status;
  }
  const r = rec['type'] === 'MCQ' ? compareMcq(rec, solve) : compareCq(rec, solve);
  const review = scratch(rec)['review'] as Review | undefined;
  const aiNoRef = r.codes.includes('NO_REFERENCE_KEY') && r.aiRed;
  const detRed = kept.some((c) => RED_CODES.has(c));
  const resolved = !!review;
  const aiRed = r.aiRed || aiNoRef;
  const yellow =
    r.codes.some((c) => c !== 'NOT_SOLVED') || kept.some((c) => YELLOW_FROM_OTHERS.has(c));
  let status: 'GREEN' | 'YELLOW' | 'RED';
  if (detRed) status = 'RED';
  else if (aiRed) status = resolved ? 'YELLOW' : 'RED';
  else if (r.green && !yellow) status = 'GREEN';
  else status = 'YELLOW';

  const triage: TriageBlock = { ...prev, status, codes: [...new Set([...kept, ...r.codes])] };
  if (rec['type'] === 'MCQ' && solve.mcq) {
    triage['aiAnswer'] = solve.mcq.answer;
    triage['aiConfidence'] = solve.mcq.confidence;
  }
  rec['triage'] = triage;
  return status;
}

export function compareBatch(batch: Batch): Record<string, number> {
  const counts: Record<string, number> = { GREEN: 0, YELLOW: 0, RED: 0, NOT_RUN: 0 };
  for (const rec of batch.records as Rec[]) counts[compareRecord(rec)]!++;
  return counts;
}

export async function compareCommand(file: string, o: { out?: string }): Promise<void> {
  const batch = await readBatch(file);
  const c = compareBatch(batch);
  await writeBatch(o.out ?? file, batch);
  console.log(
    `GREEN ${c['GREEN']}  YELLOW ${c['YELLOW']}  RED ${c['RED']}  not solved ${c['NOT_RUN']}`,
  );
}
