import ExcelJS from 'exceljs';
import { KATEX_VERSION } from '@hsc/content-format';
import { readBatch, scratch, writeBatch, type Batch } from '../lib/batch';
import { isCalcOrChem } from '../lib/classify';
import { CLI_VERSION } from '../lib/version';
import type { TriageBlock } from '../lib/triage';
import { compareBatch } from './compare';
import type { SolveState } from './solve';

type Rec = Record<string, unknown>;

export const SAMPLE_DEFAULTS = { calcChemRate: 0.1, factualRate: 0.05 };
const FILL = {
  GREEN: 'FFC6EFCE',
  YELLOW: 'FFFFEB9C',
  RED: 'FFFFC7CE',
  NOT_RUN: 'FFE7E6E6',
} as const;

/** Plain-language reasons per code, for the team (the sheet is read by content members, not engineers). */
export const REASONS: Record<string, string> = {
  KEY_MISMATCH: 'AI answer differs from the book key',
  CALC_MISMATCH: "AI's recomputed number differs from the chosen option",
  NO_REFERENCE_KEY: 'no book/official key: owner must confirm the answer',
  AI_LOW_CONFIDENCE: 'AI is not confident',
  DOUBLE_DISAGREE: 'two independent AI solves disagree',
  NOT_SOLVED: 'not solved yet (run solve, then compare)',
  CQ_SUBQ_DISAGREE: 'supplied CQ answer misses key facts the AI expects',
  CQ_CALC_MISMATCH: "CQ final value differs from the AI's calculation",
  CQ_ANSWER_UNREFERENCED: 'CQ answer has no source reference',
  KATEX_PARSE: 'formula does not render',
  MHCHEM_PARSE: 'chemistry formula does not render',
  BIJOY_DETECTED: 'text looks like Bijoy (ANSI); convert to Unicode',
  ASSET_MISSING: 'referenced image file is missing',
  OPTION_DUPLICATE: 'two options are identical',
  CQ_SUBQ_MISSING_ANSWER: 'a CQ sub-question has no answer',
  UNBALANCED_EQUATION: 'chemical equation does not balance',
  LABEL_NORMALIZED: 'option labels were removed during normalization',
  LINT_WARNING: 'explanation style warnings (see lint)',
  LINT_ERROR: 'explanation quality error (see lint)',
};

/** Seeded PRNG (mulberry32) so the F.8 sample is reproducible from `cli.samplingSeed`. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SampleOptions {
  seed: number;
  calcChemRate?: number;
  factualRate?: number;
  /** First two batches per subject: check everything (F.8). */
  fullCheck?: boolean;
}

/** Marks which GREEN records a human must still check (F.8). Returns importKeys. */
export function chooseSample(batch: Batch, o: SampleOptions): Set<string> {
  const pick = new Set<string>();
  const greens = (batch.records as Rec[]).filter(
    (r) => (r['triage'] as TriageBlock | undefined)?.status === 'GREEN',
  );
  if (o.fullCheck) return new Set(greens.map((r) => String(r['importKey'])));
  const rand = rng(o.seed);
  const groups: Array<[Rec[], number]> = [
    [[], o.calcChemRate ?? SAMPLE_DEFAULTS.calcChemRate],
    [[], o.factualRate ?? SAMPLE_DEFAULTS.factualRate],
  ];
  for (const r of greens) {
    const solve = scratch(r)['solve'] as SolveState | undefined;
    groups[isCalcOrChem(r, solve?.mcq?.numericResult != null) ? 0 : 1]![0].push(r);
  }
  for (const [recs, rate] of groups) {
    const keys = recs.map((r) => String(r['importKey'])).sort(); // stable base order, then a seeded shuffle
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [keys[i], keys[j]] = [keys[j]!, keys[i]!];
    }
    for (const k of keys.slice(0, Math.ceil(rate * keys.length))) pick.add(k);
  }
  return pick;
}

function mustCheck(rec: Rec, sampled: Set<string>): string[] {
  const t = rec['triage'] as TriageBlock | undefined;
  const why: string[] = [];
  if (t?.status === 'RED') why.push('RED: resolve before export');
  if (t?.status === 'YELLOW')
    why.push(
      t.codes?.includes('NO_REFERENCE_KEY')
        ? 'YELLOW: owner must confirm the key'
        : 'YELLOW: confirm',
    );
  if (t?.status === 'GREEN' && sampled.has(String(rec['importKey'])))
    why.push('GREEN: in the random check sample');
  if (t?.status === 'NOT_RUN') why.push('not triaged yet');
  const ex = rec['explanation'] as Rec | undefined;
  if (ex && ex['tier'] === 2 && String(ex['origin']).startsWith('AI_DRAFTED'))
    why.push('AI explanation (Tier 2): a human must read it');
  return why;
}

export const REVIEW_COLUMNS = ['decision', 'fixed_key', 'checked_by', 'note'] as const;

export async function buildReport(batch: Batch, o: SampleOptions): Promise<ExcelJS.Workbook> {
  const sampled = chooseSample(batch, o);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('triage');
  const head = [
    'importKey',
    'type',
    'status',
    'must_check',
    'reasons',
    'stem',
    'options',
    'book_key',
    'key_source',
    'ai_answer',
    'ai_confidence',
    'ai_solution',
    ...REVIEW_COLUMNS,
  ];
  ws.addRow(head).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1, xSplit: 3 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: head.length } };
  const order = { RED: 0, YELLOW: 1, NOT_RUN: 2, GREEN: 3 } as const;
  const recs = [...(batch.records as Rec[])].sort(
    (a, b) =>
      order[((a['triage'] as TriageBlock | undefined)?.status ?? 'NOT_RUN') as keyof typeof order] -
      order[((b['triage'] as TriageBlock | undefined)?.status ?? 'NOT_RUN') as keyof typeof order],
  );
  for (const rec of recs) {
    const t = rec['triage'] as TriageBlock | undefined;
    const status = t?.status ?? 'NOT_RUN';
    const solve = scratch(rec)['solve'] as SolveState | undefined;
    const ans = rec['answer'] as { correctOption: number; keySource: string } | undefined;
    const row = ws.addRow([
      rec['importKey'],
      rec['type'],
      status,
      mustCheck(rec, sampled).join('; '),
      (t?.codes ?? []).map((c) => REASONS[c] ?? c).join('; '),
      String(rec['stem']).slice(0, 300),
      ((rec['options'] as Rec[] | undefined) ?? [])
        .map((x, i) => `${i + 1}. ${String(x['text'])}`)
        .join('\n'),
      // a placeholder key (keySource NONE) is never shown as if it were a book key
      ans && ans.keySource !== 'NONE' ? ans.correctOption : '',
      ans?.keySource ?? '',
      solve?.mcq?.answer ?? '',
      solve?.mcq?.confidence ?? '',
      solve?.mcq?.solution ?? (solve?.cq ?? []).map((c) => `${c.label}: ${c.answer}`).join('\n'),
      '',
      '',
      '',
      '',
    ]);
    row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[status] } };
    row.alignment = { vertical: 'top', wrapText: true };
    const r = row.number;
    ws.getCell(r, head.indexOf('decision') + 1).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"confirm,fix,reject"'],
    };
  }
  [18, 6, 9, 30, 40, 50, 40, 8, 12, 8, 10, 50, 10, 10, 14, 30].forEach(
    (w, i) => (ws.getColumn(i + 1).width = w),
  );
  const counts = { GREEN: 0, YELLOW: 0, RED: 0, NOT_RUN: 0 };
  for (const r of recs)
    counts[
      ((r['triage'] as TriageBlock | undefined)?.status ?? 'NOT_RUN') as keyof typeof counts
    ]++;
  const sum = wb.addWorksheet('summary');
  sum.addRows([
    ['CLI version', CLI_VERSION],
    ['KaTeX version', KATEX_VERSION],
    [
      'Models',
      ((batch.cli as Rec | undefined)?.['modelLabels'] as string[] | undefined)?.join(', ') ?? '',
    ],
    ['Sampling seed', o.seed],
    ['Green sampled for human check', sampled.size],
    ...Object.entries(counts),
  ]);
  return wb;
}

export interface ReportOptions {
  out?: string;
  seed?: number | string;
  calcRate?: number | string;
  factualRate?: number | string;
  fullCheck?: boolean;
}

export async function reportCommand(file: string, o: ReportOptions): Promise<void> {
  const batch = await readBatch(file);
  compareBatch(batch); // statuses always reflect the latest lint / validation / solves
  const cli = (batch.cli ?? {}) as Rec;
  // The seed is drawn once and kept in the batch, so a re-run picks the same sample.
  const seed =
    o.seed != null
      ? Number(o.seed)
      : typeof cli['samplingSeed'] === 'number'
        ? (cli['samplingSeed'] as number)
        : Math.floor(Math.random() * 2 ** 31);
  batch.cli = { ...cli, version: CLI_VERSION, katexVersion: KATEX_VERSION, samplingSeed: seed };
  const sample = {
    seed,
    calcChemRate: o.calcRate != null ? Number(o.calcRate) : undefined,
    factualRate: o.factualRate != null ? Number(o.factualRate) : undefined,
    fullCheck: o.fullCheck,
  };
  const wb = await buildReport(batch, sample);
  const out = o.out ?? 'triage.xlsx';
  await wb.xlsx.writeFile(out);
  await writeBatch(file, batch);
  console.log(`wrote ${out} (seed ${seed})`);
}
