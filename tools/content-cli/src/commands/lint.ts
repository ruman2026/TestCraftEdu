import { allNumbers, allText, sameNumber } from '../lib/classify';
import { ceExpressions, isBalanced } from '../lib/chem';
import { readBatch, scratch, writeBatch, type Batch } from '../lib/batch';
import { setOwnedCodes } from '../lib/triage';
import type { SolveState } from './solve';

type Rec = Record<string, unknown>;
export interface LintMessage {
  level: 'ERROR' | 'WARNING';
  code: string;
  field: string;
  text: string;
}

export const LINT_CODES: readonly string[] = ['UNBALANCED_EQUATION', 'LINT_WARNING', 'LINT_ERROR'];

/**
 * Starter lint settings (PRD F.2). The filler list and the length cap are editorial choices, not PRD rules:
 * the content team should review and extend them.
 */
export const LINT_CONFIG = {
  fillerPhrases: [
    'আমরা জানি যে',
    'এটা সুস্পষ্ট যে',
    'সুতরাং বলা যায় যে',
    'it is clear that',
    'obviously',
    'as we all know',
    'needless to say',
  ],
  maxReasoningChars: 1200,
  cqMarks: { KA: 1, KHA: 2, GA: 3, GHA: 4 } as Record<string, number>,
  cqTotalMarks: 10,
};

/** Unit spellings that mean the same thing; seeing two spellings in one record is flagged. */
const UNIT_FORMS: Array<{ name: string; forms: RegExp[] }> = [
  { name: 'm/s', forms: [/\bm\s*\/\s*s\b/, /\bm\s*s\s*\^\s*\{?\s*-1\s*\}?/, /ms⁻¹/] },
  {
    name: 'kg/m³',
    forms: [/\bkg\s*\/\s*m\s*\^?\s*\{?3\}?/, /kg\s*m\s*\^\s*\{?\s*-3\s*\}?/, /kg\s*m⁻³/],
  },
  { name: 'J/mol', forms: [/\bJ\s*\/\s*mol\b/, /\bJ\s*mol\s*\^\s*\{?\s*-1\s*\}?/, /J\s*mol⁻¹/] },
];

export function lintRecord(rec: Rec): LintMessage[] {
  const m: LintMessage[] = [];
  const add = (level: LintMessage['level'], code: string, field: string, text: string) =>
    m.push({ level, code, field, text });
  const ex = rec['explanation'] as Rec | undefined;
  const nOpts = ((rec['options'] as unknown[] | undefined) ?? []).length;

  if (ex) {
    for (const k of ['concept', 'reasoning', 'misconception']) {
      const t = ex[k];
      if (typeof t !== 'string') continue;
      const lower = t.toLowerCase();
      for (const f of LINT_CONFIG.fillerPhrases)
        if (lower.includes(f.toLowerCase()))
          add('WARNING', 'FILLER_PHRASE', `explanation.${k}`, `filler phrase "${f}"`);
    }
    const reasoning = ex['reasoning'];
    if (typeof reasoning === 'string' && reasoning.length > LINT_CONFIG.maxReasoningChars)
      add(
        'WARNING',
        'EXPLANATION_TOO_LONG',
        'explanation.reasoning',
        `${reasoning.length} characters (limit ${LINT_CONFIG.maxReasoningChars})`,
      );
    if (ex['tier'] === 2) {
      const notes = ex['optionNotes'] as Array<string | null> | undefined;
      if (!notes || notes.length !== nOpts || notes.some((n) => !n || !n.trim()))
        add(
          'ERROR',
          'TIER2_NOTES_MISSING',
          'explanation.optionNotes',
          'a Tier 2 explanation needs a note for every option',
        );
    }
  }

  // chemistry: simple equations only; anything we cannot parse is left alone
  const texts = allText(rec);
  texts.forEach((t) => {
    for (const eq of ceExpressions(t))
      if (isBalanced(eq) === false)
        add('ERROR', 'UNBALANCED_EQUATION', 'text', `\\ce{${eq}} does not balance`);
  });

  // unit consistency across the whole record
  const blob = texts.join('\n');
  for (const u of UNIT_FORMS) {
    const used = u.forms.filter((re) => re.test(blob)).length;
    if (used > 1)
      add('WARNING', 'UNIT_INCONSISTENT', 'text', `${u.name} is written in more than one way`);
  }

  // numeric recheck: the AI's recomputed result should appear in the explanation when there is one
  const solve = scratch(rec)['solve'] as SolveState | undefined;
  const res = solve?.mcq?.numericResult;
  if (res != null && ex && typeof ex['reasoning'] === 'string') {
    const nums = allNumbers(ex['reasoning']);
    if (nums.length && !nums.some((n) => sameNumber(n, res)))
      add(
        'WARNING',
        'NUMERIC_RECHECK',
        'explanation.reasoning',
        `the explanation never reaches ${res} (the AI's result)`,
      );
  }

  if (rec['type'] === 'CQ') {
    const subs = (rec['subQuestions'] as Array<{ label: string; marks: number }>) ?? [];
    const off = subs.filter(
      (s) => LINT_CONFIG.cqMarks[s.label] !== undefined && LINT_CONFIG.cqMarks[s.label] !== s.marks,
    );
    const total = subs.reduce((t, s) => t + s.marks, 0);
    if (off.length || (subs.length === 4 && total !== LINT_CONFIG.cqTotalMarks))
      add(
        'WARNING',
        'CQ_MARKS_PATTERN',
        'subQuestions',
        'marks are not the usual ক1/খ2/গ3/ঘ4 = 10',
      );
  }
  return m;
}

export function lintBatch(batch: Batch): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const rec of batch.records as Rec[]) {
    const msgs = lintRecord(rec);
    scratch(rec)['lint'] = msgs;
    errors += msgs.filter((x) => x.level === 'ERROR').length;
    warnings += msgs.filter((x) => x.level === 'WARNING').length;
    const codes = new Set<string>();
    if (msgs.some((x) => x.code === 'UNBALANCED_EQUATION')) codes.add('UNBALANCED_EQUATION'); // Red (F.4)
    if (msgs.some((x) => x.level === 'ERROR' && x.code !== 'UNBALANCED_EQUATION'))
      codes.add('LINT_ERROR');
    if (msgs.some((x) => x.level === 'WARNING')) codes.add('LINT_WARNING');
    setOwnedCodes(rec, LINT_CODES, codes);
  }
  return { errors, warnings };
}

export async function lintCommand(file: string, o: { out?: string }): Promise<void> {
  const batch = await readBatch(file);
  const r = lintBatch(batch);
  for (const [i, rec] of (batch.records as Rec[]).entries())
    for (const x of (scratch(rec)['lint'] as LintMessage[]) ?? [])
      console.log(
        `#${i + 1} ${String(rec['importKey'])}: ${x.level} ${x.code} ${x.field} ${x.text}`,
      );
  await writeBatch(o.out ?? file, batch);
  console.log(`${r.errors} lint errors, ${r.warnings} warnings`);
}
