import {
  canonicalJson,
  duplicateHashCq,
  duplicateHashMcq,
  fixed2,
  HASH_FORMAT_VERSION,
  sha256Hex,
} from './hash';
import { normalizeText, stripOptionLabel, toSearchText } from './normalize';
import { renderRich, type AssetRef, type McqFormat, type RenderIssue } from './render';

export type Origin = 'HUMAN' | 'AI_DRAFTED' | 'AI_DRAFTED_HUMAN_EDITED';
export type Language = 'BN' | 'EN';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type CqLabel = 'KA' | 'KHA' | 'GA' | 'GHA';
export type CognitiveLevel = 'KNOWLEDGE' | 'COMPREHENSION' | 'APPLICATION' | 'HIGHER_ABILITY';

export const CQ_LABELS: readonly CqLabel[] = ['KA', 'KHA', 'GA', 'GHA'];

export interface ExplanationInput {
  tier: 1 | 2;
  concept?: string | null;
  reasoning?: string | null;
  misconception?: string | null;
  sourceRef?: string | null;
  origin: Origin;
  generatorLabel?: string | null;
  styleGuideVersion?: string | null;
}

export interface McqContent {
  type: 'MCQ';
  language: Language;
  stem: string;
  mcqFormat: McqFormat;
  difficulty?: Difficulty | null;
  /** Default 1. */
  marks?: number;
  options: Array<{ text: string }>;
  /** 1-based position of the single correct option. */
  correctOption: number;
  explanation?: ExplanationInput | null;
  optionNotes?: Array<{ position: number; note: string }>;
  /** The exact immutable stimulus this version renders with (its `contentHash`), if any. */
  stimulusContentHash?: string | null;
}

export interface CqSubQuestionInput {
  label: CqLabel;
  prompt: string;
  marks: number;
  cognitiveLevel?: CognitiveLevel | null;
  answer?: { text: string; origin: Origin; sourceRef?: string | null } | null;
}

export interface CqContent {
  type: 'CQ';
  language: Language;
  stem: string;
  difficulty?: Difficulty | null;
  subQuestions: CqSubQuestionInput[];
}

export type QuestionContent = McqContent | CqContent;

export interface FieldIssue {
  /** Dotted path of the field, e.g. `options[2].text` (named in the import row error, PRD B.1 criterion 6). */
  path: string;
  code: string;
  message: string;
  snippet?: string;
}

export interface PreparedRich {
  source: string;
  html: string;
}

export interface PreparedVersion {
  type: 'MCQ' | 'CQ';
  language: Language;
  stem: PreparedRich;
  searchText: string;
  duplicateHash: string;
  versionHash: string;
  mcqFormat: McqFormat | null;
  difficulty: Difficulty | null;
  /** Fixed two-place decimal string for the numeric(5,2) column. */
  defaultMarks: string;
  options: Array<PreparedRich & { position: number; searchText: string }>;
  correctPosition: number | null;
  explanation: null | {
    tier: 1 | 2;
    concept: PreparedRich | null;
    reasoning: PreparedRich | null;
    misconception: PreparedRich | null;
    sourceRef: string | null;
    origin: Origin;
    generatorLabel: string | null;
    styleGuideVersion: string | null;
  };
  optionNotes: Array<{ position: number; note: PreparedRich }>;
  subQuestions: Array<{
    label: CqLabel;
    position: number;
    prompt: PreparedRich;
    marks: string;
    cognitiveLevel: CognitiveLevel | null;
    answer: null | { answer: PreparedRich; origin: Origin; sourceRef: string | null };
  }>;
  stimulusContentHash: string | null;
  /** Every asset referenced by any field (deduplicated by id). */
  assets: AssetRef[];
}

export interface PrepareContext {
  resolveAsset?: (ref: string) => AssetRef | null;
}

export interface PrepareResult {
  version: PreparedVersion | null;
  issues: FieldIssue[];
  warnings: string[];
}

export const MCQ_OPTIONS_MIN = 2;
export const MCQ_OPTIONS_MAX = 6;
export const CQ_SUBS_MIN = 1;
export const CQ_SUBS_MAX = 4;

class Collector {
  issues: FieldIssue[] = [];
  warnings: string[] = [];
  assets = new Map<string, AssetRef>();

  add(path: string, code: string, message: string, snippet?: string) {
    this.issues.push({ path, code, message, ...(snippet ? { snippet } : {}) });
  }

  /** Normalize, render and record issues for one rich field. */
  rich(
    path: string,
    text: string,
    ctx: PrepareContext,
    mcqFormat: McqFormat | null = null,
  ): PreparedRich {
    const source = normalizeText(text);
    if (source.length === 0) this.add(path, 'EMPTY_FIELD', 'must not be empty');
    const r = renderRich(source, {
      mcqFormat,
      ...(ctx.resolveAsset ? { resolveAsset: ctx.resolveAsset } : {}),
    });
    for (const i of r.issues)
      this.add(path, i.code satisfies RenderIssue['code'], i.message, i.snippet);
    for (const w of r.warnings) this.warnings.push(`${path}: ${w}`);
    for (const a of r.assets) this.assets.set(a.id, a);
    return { source, html: r.html };
  }
}

function optionalRich(
  c: Collector,
  path: string,
  text: string | null | undefined,
  ctx: PrepareContext,
) {
  return text && normalizeText(text).length > 0 ? c.rich(path, text, ctx) : null;
}

function validMarks(c: Collector, path: string, n: number): boolean {
  if (!Number.isFinite(n) || n < 0 || n > 999.99) {
    c.add(path, 'MARKS_INVALID', 'must be a number from 0 to 999.99');
    return false;
  }
  return true;
}

/**
 * Pure preparation of one version's content (PRD D.3.2, D.3.6, E.7, E.9): normalizes every field,
 * renders it, checks structure and computes both hashes. No database access, so the same code runs in
 * the import dry run, the editor and the CLI. `version` is null when any issue was found.
 */
export function prepareQuestionVersion(
  input: QuestionContent,
  ctx: PrepareContext = {},
): PrepareResult {
  const c = new Collector();
  const format: McqFormat | null = input.type === 'MCQ' ? input.mcqFormat : null;
  const stem = c.rich('stem', input.stem, ctx, format);
  const difficulty = input.difficulty ?? null;

  let prepared: PreparedVersion;

  if (input.type === 'MCQ') {
    const n = input.options.length;
    if (n < MCQ_OPTIONS_MIN || n > MCQ_OPTIONS_MAX)
      c.add(
        'options',
        'OPTION_COUNT',
        `an MCQ needs ${MCQ_OPTIONS_MIN} to ${MCQ_OPTIONS_MAX} options, got ${n}`,
      );
    if (
      !Number.isInteger(input.correctOption) ||
      input.correctOption < 1 ||
      input.correctOption > n
    )
      c.add('correctOption', 'CORRECT_OPTION_RANGE', `must be a position from 1 to ${n}`);
    const marks = input.marks ?? 1;
    validMarks(c, 'marks', marks);

    const options = input.options.map((o, i) => {
      const r = c.rich(`options[${i}].text`, stripOptionLabel(normalizeText(o.text)), ctx);
      return { ...r, position: i + 1, searchText: toSearchText(r.source) };
    });
    const explanation = input.explanation
      ? {
          tier: input.explanation.tier,
          concept: optionalRich(c, 'explanation.concept', input.explanation.concept, ctx),
          reasoning: optionalRich(c, 'explanation.reasoning', input.explanation.reasoning, ctx),
          misconception: optionalRich(
            c,
            'explanation.misconception',
            input.explanation.misconception,
            ctx,
          ),
          sourceRef: input.explanation.sourceRef ?? null,
          origin: input.explanation.origin,
          generatorLabel: input.explanation.generatorLabel ?? null,
          styleGuideVersion: input.explanation.styleGuideVersion ?? null,
        }
      : null;
    if (explanation && explanation.tier !== 1 && explanation.tier !== 2)
      c.add('explanation.tier', 'TIER_INVALID', 'must be 1 or 2');

    const seen = new Set<number>();
    const optionNotes = (input.optionNotes ?? []).map((o, i) => {
      if (o.position < 1 || o.position > n)
        c.add(`optionNotes[${i}].position`, 'OPTION_NOTE_RANGE', 'no such option');
      if (seen.has(o.position))
        c.add(`optionNotes[${i}].position`, 'OPTION_NOTE_DUPLICATE', 'one note per option');
      seen.add(o.position);
      return { position: o.position, note: c.rich(`optionNotes[${i}].note`, o.note, ctx) };
    });

    prepared = {
      type: 'MCQ',
      language: input.language,
      stem,
      searchText: toSearchText(stem.source, ...options.map((o) => o.source)),
      duplicateHash: duplicateHashMcq(
        stem.source,
        options.map((o) => ({ text: o.source })),
        input.stimulusContentHash,
      ),
      versionHash: '',
      mcqFormat: input.mcqFormat,
      difficulty,
      defaultMarks: fixed2(Number.isFinite(marks) ? marks : 0),
      options,
      correctPosition: input.correctOption,
      explanation,
      optionNotes,
      subQuestions: [],
      stimulusContentHash: input.stimulusContentHash ?? null,
      assets: [],
    };
  } else {
    const subs = input.subQuestions;
    if (subs.length < CQ_SUBS_MIN || subs.length > CQ_SUBS_MAX)
      c.add(
        'subQuestions',
        'SUBQUESTION_COUNT',
        `a CQ needs ${CQ_SUBS_MIN} to ${CQ_SUBS_MAX} sub-questions, got ${subs.length}`,
      );
    const labels = new Set<CqLabel>();
    let total = 0;
    const subQuestions = subs.map((s, i) => {
      const p = `subQuestions[${i}]`;
      if (!CQ_LABELS.includes(s.label))
        c.add(`${p}.label`, 'LABEL_INVALID', 'must be KA, KHA, GA or GHA');
      if (labels.has(s.label))
        c.add(`${p}.label`, 'SUBQUESTION_LABEL_DUPLICATE', 'each label may appear once');
      labels.add(s.label);
      const okMarks = validMarks(c, `${p}.marks`, s.marks);
      if (okMarks) total += s.marks;
      return {
        label: s.label,
        position: CQ_LABELS.indexOf(s.label) + 1,
        prompt: c.rich(`${p}.prompt`, s.prompt, ctx),
        marks: fixed2(okMarks ? s.marks : 0),
        cognitiveLevel: s.cognitiveLevel ?? null,
        answer: s.answer
          ? {
              answer: c.rich(`${p}.answer.text`, s.answer.text, ctx),
              origin: s.answer.origin,
              sourceRef: s.answer.sourceRef ?? null,
            }
          : null,
      };
    });
    subQuestions.sort((a, b) => a.position - b.position);
    prepared = {
      type: 'CQ',
      language: input.language,
      stem,
      searchText: toSearchText(stem.source, ...subQuestions.map((s) => s.prompt.source)),
      duplicateHash: duplicateHashCq(
        stem.source,
        subQuestions.map((s) => s.prompt.source),
      ),
      versionHash: '',
      mcqFormat: null,
      difficulty,
      defaultMarks: fixed2(total),
      options: [],
      correctPosition: null,
      explanation: null,
      optionNotes: [],
      subQuestions,
      stimulusContentHash: null,
      assets: [],
    };
  }

  prepared.assets = [...c.assets.values()].sort((a, b) =>
    a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : 0,
  );
  prepared.versionHash = computeVersionHash(prepared);
  return {
    version: c.issues.length === 0 ? prepared : null,
    issues: c.issues,
    warnings: c.warnings,
  };
}

/**
 * `versionHash` (PRD E.7): SHA-256 of canonical JSON of every versioned content field. Provenance
 * labels (origin, generatorLabel, styleGuideVersion, sourceRef, triage) are metadata, not content, so
 * a re-import that only changes them is `SKIP_IDENTICAL`. Everything the student can see, including
 * the answer key and explanation, is in the hash: a key-only or explanation-only change is a new version.
 */
export function computeVersionHash(v: PreparedVersion): string {
  const rich = (r: PreparedRich | null) => (r ? r.source : null);
  return sha256Hex(
    canonicalJson({
      h: HASH_FORMAT_VERSION,
      type: v.type,
      language: v.language,
      stem: v.stem.source,
      mcqFormat: v.mcqFormat,
      difficulty: v.difficulty,
      defaultMarks: v.defaultMarks,
      options: v.options.map((o) => ({ position: o.position, text: o.source })),
      correctPosition: v.correctPosition,
      explanation: v.explanation
        ? {
            tier: v.explanation.tier,
            concept: rich(v.explanation.concept),
            reasoning: rich(v.explanation.reasoning),
            misconception: rich(v.explanation.misconception),
          }
        : null,
      optionNotes: [...v.optionNotes]
        .sort((a, b) => a.position - b.position)
        .map((n) => ({ position: n.position, note: n.note.source })),
      subQuestions: v.subQuestions.map((s) => ({
        label: s.label,
        position: s.position,
        prompt: s.prompt.source,
        marks: s.marks,
        cognitiveLevel: s.cognitiveLevel,
        answer: s.answer ? s.answer.answer.source : null,
      })),
      stimulus: v.stimulusContentHash,
      assets: v.assets.map((a) => a.sha256),
    }),
  );
}
