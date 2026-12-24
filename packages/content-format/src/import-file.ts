import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import importSchema from '../schema/import-1.0.json' with { type: 'json' };
import { detectBijoy } from './bijoy';
import { normalizeForHash, normalizeText, stripOptionLabel } from './normalize';
import {
  CQ_LABELS,
  prepareQuestionVersion,
  type CqContent,
  type FieldIssue,
  type McqContent,
  type PreparedVersion,
  type PrepareContext,
} from './prepare';
import { renderRich, type AssetRef } from './render';
import { stimulusContentHash } from './stimulus';

// Import file validation (PRD E.8 step 2, E.10, E.11; QUESTION_DATA_FORMAT §3-4). Pure: no database, no
// clock, so the server dry run, the commit job and the content CLI all call the same function. Checks that
// need the database (codes, duplicates, appearance slots, roles, action prediction) belong to the planner.

export const IMPORT_SCHEMA_VERSION = '1.0';
export const IMPORT_MAX_RECORDS = 5000;

export type MessageLevel = 'ERROR' | 'WARNING';
/** One row message (PRD D.9 `messages`, E.11). `field` is a dotted path such as `options[2].text`. */
export interface ImportMessage {
  level: MessageLevel;
  code: string;
  field: string;
  text: string;
}

// ───────── typed view of a schema-valid record (the schema is the authority) ─────────

export interface ImportAppearance {
  body: string;
  examKind: string;
  year: number;
  subject: string;
  paper?: number | null;
  section: 'MCQ' | 'CQ' | 'COMBINED';
  set?: string | null;
  syllabusVariant?: string | null;
  unit?: string | null;
  questionNumber: string;
  sortKey: number;
  marks?: number | null;
  citation?: string | null;
}

export interface ImportMapping {
  subject: string;
  paper: number;
  chapter: number;
  topic?: string | null;
  primary?: boolean;
}

export interface ImportTriage {
  status: 'GREEN' | 'YELLOW' | 'RED' | 'NOT_RUN';
  codes?: string[];
  aiAnswer?: number | null;
  aiConfidence?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  humanCheckedBy?: string | null;
  humanCheckedAt?: string | null;
}

interface RecordCommon {
  importKey: string;
  language: 'BN' | 'EN';
  stem: string;
  isSample?: boolean;
  examOnly?: boolean;
  publish?: boolean;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD' | null;
  mappings?: ImportMapping[];
  replaceMappings?: boolean;
  appearances?: ImportAppearance[];
  family?: { familyKey: string; variantType: string; titleBn?: string | null } | null;
  rights?: { rightsStatus?: string; sourceType?: string | null; sourceNote?: string | null };
  triage?: ImportTriage;
  assets?: Array<{ ref: string; file?: string; webFile?: string; altBn?: string; altEn?: string }>;
  changeNote?: string | null;
  changeKind?: string | null;
}

export interface ImportMcqRecord extends RecordCommon {
  type: 'MCQ';
  mcqFormat?: 'STANDARD' | 'MULTIPLE_COMPLETION';
  stimulus?: { stimulusKey: string; order: number } | null;
  options: Array<{ text: string }>;
  answer: { correctOption: number; keySource: 'BOOK_KEY' | 'BOARD_OFFICIAL' | 'TEAM' | 'NONE' };
  marks?: number;
  explanation?: {
    tier: 1 | 2;
    concept?: string;
    reasoning?: string;
    misconception?: string;
    optionNotes?: Array<string | null>;
    sourceRef?: string | null;
    origin: 'HUMAN' | 'AI_DRAFTED' | 'AI_DRAFTED_HUMAN_EDITED';
    generator?: string | null;
    styleGuideVersion?: string | null;
  };
}

export interface ImportCqRecord extends RecordCommon {
  type: 'CQ';
  stimulus?: unknown;
  subQuestions: Array<{
    label: 'KA' | 'KHA' | 'GA' | 'GHA';
    prompt: string;
    marks: number;
    cognitiveLevel?: 'KNOWLEDGE' | 'COMPREHENSION' | 'APPLICATION' | 'HIGHER_ABILITY' | null;
    answer?: {
      text: string;
      origin: 'HUMAN' | 'AI_DRAFTED' | 'AI_DRAFTED_HUMAN_EDITED';
      sourceRef?: string | null;
    };
  }>;
}

export type ImportRecord = ImportMcqRecord | ImportCqRecord;

export interface ImportStimulusDef {
  stimulusKey: string;
  titleBn?: string | null;
  body: string;
}

export interface ImportHeader {
  schemaVersion: string;
  batchLabel: string | null;
  mode: 'CREATE_ONLY' | 'UPSERT';
}

export interface ImportRecordResult {
  /** 0-based position in `records`; the UI shows `index + 1`. */
  index: number;
  importKey: string;
  /** Present when the record passed the JSON Schema (it may still carry content errors). */
  record: ImportRecord | null;
  messages: ImportMessage[];
  /** Present only when the record has no ERROR message. */
  prepared: PreparedVersion | null;
  stimulusKey: string | null;
}

export interface ImportStimulusResult {
  index: number;
  stimulusKey: string;
  messages: ImportMessage[];
  /** Normalized body, rendered HTML and hash; present only when the stimulus has no ERROR. */
  prepared: null | {
    titleBn: string | null;
    body: string;
    html: string;
    contentHash: string;
    assets: AssetRef[];
  };
}

export interface ImportDocumentResult {
  /** File-level errors (schema version, size, structure). When any is an ERROR nothing else is processed. */
  fileMessages: ImportMessage[];
  header: ImportHeader | null;
  stimuli: ImportStimulusResult[];
  records: ImportRecordResult[];
}

export interface ImportValidateOptions {
  /** Resolves the part after `asset:` as written in the file (`sha256:<hex>` or `file:<path>`). */
  resolveAsset?: PrepareContext['resolveAsset'];
  /** Applied to every rich string before it is prepared (the server rewrites asset refs to media ids). */
  rewriteText?: (text: string) => string;
  /**
   * Keep every record's prepared version without its rendered HTML (all `html` fields are empty).
   * Rendered KaTeX for a 5,000-record file does not fit the worker's memory (PRD M.4, N.8). Whoever
   * saves a record must render it again first with `renderImportRecord`.
   */
  discardHtml?: boolean;
}

function withoutHtml(v: PreparedVersion): PreparedVersion {
  const bare = <T extends { html: string }>(r: T): T => ({ ...r, html: '' });
  const optional = <T extends { html: string }>(r: T | null) => (r ? bare(r) : null);
  const e = v.explanation;
  return {
    ...v,
    stem: bare(v.stem),
    options: v.options.map(bare),
    explanation: e
      ? {
          ...e,
          concept: optional(e.concept),
          reasoning: optional(e.reasoning),
          misconception: optional(e.misconception),
        }
      : null,
    optionNotes: v.optionNotes.map((n) => ({ ...n, note: bare(n.note) })),
    subQuestions: v.subQuestions.map((s) => ({
      ...s,
      prompt: bare(s.prompt),
      answer: s.answer ? { ...s.answer, answer: bare(s.answer.answer) } : null,
    })),
  };
}

/** The full prepared version of one record that passed validation, rendered again from its source. */
export function renderImportRecord(
  rv: ImportRecordResult,
  opts: ImportValidateOptions = {},
): PreparedVersion | null {
  if (!rv.record || !rv.prepared) return null;
  const rewrite = opts.rewriteText ?? ((s: string) => s);
  const content = toContent(rewriteRecord(rv.record, rewrite), rv.prepared.stimulusContentHash);
  return prepareQuestionVersion(
    content,
    opts.resolveAsset ? { resolveAsset: opts.resolveAsset } : {},
  ).version;
}

// ───────── JSON Schema (compiled once) ─────────

const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
ajv.addSchema(importSchema);
const SCHEMA_ID = importSchema.$id;

const headerSchema = {
  ...importSchema,
  $id: `${SCHEMA_ID.replace('.json', '-header.json')}`,
  properties: {
    ...importSchema.properties,
    // records are validated one by one, so one bad record cannot hide the others
    records: { type: 'array', minItems: 1, maxItems: IMPORT_MAX_RECORDS },
    stimuli: { type: 'array', maxItems: 2000 },
  },
};
const validateHeader: ValidateFunction = ajv.compile(headerSchema);
const validateMcq = ajv.getSchema(`${SCHEMA_ID}#/$defs/mcq`) as ValidateFunction;
const validateCq = ajv.getSchema(`${SCHEMA_ID}#/$defs/cq`) as ValidateFunction;
const validateStimulus = ajv.getSchema(`${SCHEMA_ID}#/$defs/stimulusDef`) as ValidateFunction;

const err = (code: string, field: string, text: string): ImportMessage => ({
  level: 'ERROR',
  code,
  field,
  text,
});
const warn = (code: string, field: string, text: string): ImportMessage => ({
  level: 'WARNING',
  code,
  field,
  text,
});

/** `/options/2/text` → `options[2].text` */
export function pointerToPath(pointer: string): string {
  return pointer
    .split('/')
    .filter(Boolean)
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((acc, p) => (/^\d+$/.test(p) ? `${acc}[${p}]` : acc ? `${acc}.${p}` : p), '');
}

function join(base: string, rest: string): string {
  return base && rest ? `${base}.${rest}` : base || rest;
}

/** Plain-language messages for JSON Schema failures (E.11). Noise from `allOf`/`if` wrappers is dropped. */
function schemaMessages(errors: ErrorObject[] | null | undefined, base = ''): ImportMessage[] {
  const out: ImportMessage[] = [];
  const seen = new Set<string>();
  for (const e of errors ?? []) {
    if (e.keyword === 'if' || e.keyword === 'allOf' || e.keyword === 'oneOf') continue;
    // The board-paper rule is reported as BOARD_SET_NOT_ALLOWED by the explicit check below.
    if (e.schemaPath.includes('/then/')) continue;
    let field = join(base, pointerToPath(e.instancePath));
    let code = 'SCHEMA_INVALID';
    let text = e.message ?? 'is not valid';
    if (e.keyword === 'required') {
      const missing = String((e.params as { missingProperty?: string }).missingProperty);
      field = join(field, missing);
      code = 'REQUIRED_FIELD';
      text = 'is required';
    } else if (e.keyword === 'minLength' && /\b(text|prompt|stem|body)$/.test(field)) {
      code = 'REQUIRED_FIELD';
      text = 'is empty';
    } else if (e.keyword === 'additionalProperties') {
      const extra = String((e.params as { additionalProperty?: string }).additionalProperty);
      field = join(field, extra);
      code = 'UNKNOWN_FIELD';
      text = 'is not a field of this format';
    } else if (e.keyword === 'pattern' && /importKey$|stimulusKey$/.test(field)) {
      code = 'IMPORT_KEY_FORMAT';
      text = 'must be 6–80 characters: lowercase letters, digits and hyphens';
    } else if (e.keyword === 'maxLength' && /^\d/.test(String(e.params['limit'] ?? ''))) {
      text = `is too long (max ${String(e.params['limit'])} characters)`;
    }
    const key = `${code}|${field}|${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(err(code, field, text));
  }
  return out;
}

// ───────── helpers over the typed record ─────────

const BOARD_KINDS = new Set(['HSC_BOARD', 'SSC_BOARD']);
const ROMAN_STATEMENT = /^\s*(?:i{1,3}|iv|v)\.\s+\S/;
const stripFlags = (t: string) => stripOptionLabel(normalizeText(t));

/** Every Bengali-capable rich field with its path, for the Bijoy check. */
function richFields(r: ImportRecord): Array<[string, string]> {
  const out: Array<[string, string]> = [['stem', r.stem]];
  if (r.type === 'MCQ') {
    r.options.forEach((o, i) => out.push([`options[${i}].text`, o.text]));
    const ex = r.explanation;
    if (ex) {
      if (ex.concept) out.push(['explanation.concept', ex.concept]);
      if (ex.reasoning) out.push(['explanation.reasoning', ex.reasoning]);
      if (ex.misconception) out.push(['explanation.misconception', ex.misconception]);
      ex.optionNotes?.forEach((n, i) => {
        if (n) out.push([`explanation.optionNotes[${i}]`, n]);
      });
    }
  } else {
    r.subQuestions.forEach((s, i) => {
      out.push([`subQuestions[${i}].prompt`, s.prompt]);
      if (s.answer) out.push([`subQuestions[${i}].answer.text`, s.answer.text]);
    });
  }
  return out;
}

/** Rewrite every rich string of a record (pure; used for the server's asset id rewrite). */
function rewriteRecord<T extends ImportRecord>(r: T, fn: (s: string) => string): T {
  const c = structuredClone(r);
  c.stem = fn(c.stem);
  if (c.type === 'MCQ') {
    c.options = c.options.map((o) => ({ text: fn(o.text) }));
    if (c.explanation) {
      const ex = c.explanation;
      if (ex.concept) ex.concept = fn(ex.concept);
      if (ex.reasoning) ex.reasoning = fn(ex.reasoning);
      if (ex.misconception) ex.misconception = fn(ex.misconception);
      if (ex.optionNotes) ex.optionNotes = ex.optionNotes.map((n) => (n ? fn(n) : n));
    }
  } else {
    for (const s of c.subQuestions) {
      s.prompt = fn(s.prompt);
      if (s.answer) s.answer = { ...s.answer, text: fn(s.answer.text) };
    }
  }
  return c;
}

function issueToMessage(i: FieldIssue): ImportMessage {
  let code = i.code;
  let text = i.message;
  if (code === 'KATEX_ERROR') {
    const chem = i.snippet ? /\\ce\s*\{/.test(i.snippet) : false;
    code = chem ? 'MHCHEM_PARSE' : 'KATEX_PARSE';
    text = i.snippet ? `${i.message}: "${i.snippet}"` : i.message;
  } else if (code === 'EMPTY_FIELD') code = 'REQUIRED_FIELD';
  else if (code === 'CORRECT_OPTION_RANGE') code = 'ANSWER_OUT_OF_RANGE';
  else if (code === 'ASSET_MISSING' && i.snippet) text = `${i.message}: ${i.snippet}`;
  return err(code, i.path, text);
}

/**
 * The editable content of a schema-valid record, with every rich string passed through `rewrite` first.
 * The commit job feeds this to the question services, which prepare it again (same code, same hashes).
 */
export function recordToContent(
  record: ImportRecord,
  rewrite: (text: string) => string = (t) => t,
  stimulusHash: string | null = null,
): McqContent | CqContent {
  return toContent(rewriteRecord(record, rewrite), stimulusHash);
}

function toContent(r: ImportRecord, stimulusHash: string | null): McqContent | CqContent {
  if (r.type === 'MCQ') {
    const ex = r.explanation;
    const notes = (ex?.optionNotes ?? [])
      .map((note, i) => ({ position: i + 1, note: note ?? '' }))
      .filter((n) => n.note.length > 0);
    return {
      type: 'MCQ',
      language: r.language,
      stem: r.stem,
      mcqFormat: r.mcqFormat ?? 'STANDARD',
      difficulty: r.difficulty ?? null,
      marks: r.marks ?? 1,
      options: r.options,
      correctOption: r.answer.correctOption,
      explanation: ex
        ? {
            tier: ex.tier,
            concept: ex.concept ?? null,
            reasoning: ex.reasoning ?? null,
            misconception: ex.misconception ?? null,
            sourceRef: ex.sourceRef ?? null,
            origin: ex.origin,
            generatorLabel: ex.generator ?? null,
            styleGuideVersion: ex.styleGuideVersion ?? null,
          }
        : null,
      optionNotes: notes,
      stimulusContentHash: stimulusHash,
    };
  }
  return {
    type: 'CQ',
    language: r.language,
    stem: r.stem,
    difficulty: r.difficulty ?? null,
    subQuestions: r.subQuestions.map((s) => ({
      label: s.label,
      prompt: s.prompt,
      marks: s.marks,
      cognitiveLevel: s.cognitiveLevel ?? null,
      answer: s.answer
        ? { text: s.answer.text, origin: s.answer.origin, sourceRef: s.answer.sourceRef ?? null }
        : null,
    })),
  };
}

// ───────── static checks that need only the record ─────────

function staticChecks(r: ImportRecord): ImportMessage[] {
  const m: ImportMessage[] = [];

  (r.appearances ?? []).forEach((a, i) => {
    if (BOARD_KINDS.has(a.examKind) && a.set != null)
      m.push(
        err(
          'BOARD_SET_NOT_ALLOWED',
          `appearances[${i}].set`,
          'a board paper has one canonical source: leave "set" empty and put the printed set in "citation"',
        ),
      );
  });

  if (r.triage?.status === 'RED') {
    const codes = r.triage.codes?.length ? ` (${r.triage.codes.join(', ')})` : '';
    m.push(err('TRIAGE_RED', 'triage.status', `marked Red by the content CLI${codes}`));
  }
  if (r.triage?.humanCheckedAt && Number.isNaN(Date.parse(r.triage.humanCheckedAt)))
    m.push(err('INVALID_DATE', 'triage.humanCheckedAt', 'is not a valid date and time'));

  if (r.language === 'BN') {
    for (const [field, text] of richFields(r)) {
      const v = detectBijoy(normalizeText(text));
      if (v === 'DETECTED')
        m.push(
          err('BIJOY_DETECTED', field, 'looks like Bijoy (ANSI) text. Convert it to Unicode first'),
        );
      else if (v === 'SUSPECTED')
        m.push(warn('BIJOY_SUSPECTED', field, 'may be Bijoy (ANSI) text. Please check it'));
    }
  }

  if (r.type === 'MCQ') {
    const n = r.options.length;
    const seen = new Map<string, number>();
    r.options.forEach((o, i) => {
      const key = normalizeForHash(stripFlags(o.text), { keepDelimiters: true });
      const first = seen.get(key);
      if (first !== undefined)
        m.push(err('OPTION_DUPLICATE', `options[${i}].text`, `is the same as option ${first + 1}`));
      else seen.set(key, i);
    });
    if (r.explanation?.optionNotes && r.explanation.optionNotes.length !== n)
      m.push(
        err(
          'OPTION_NOTES_LENGTH',
          'explanation.optionNotes',
          `needs one entry per option (${n}), got ${r.explanation.optionNotes.length}`,
        ),
      );
    const statements = r.stem.split('\n').filter((l) => ROMAN_STATEMENT.test(l)).length;
    const format = r.mcqFormat ?? 'STANDARD';
    if (format === 'MULTIPLE_COMPLETION' && statements < 2)
      m.push(
        warn(
          'MULTI_COMPLETION_FORMAT',
          'mcqFormat',
          'needs at least two statements "i." "ii." on separate lines',
        ),
      );
    if (format === 'STANDARD' && statements >= 2)
      m.push(
        warn(
          'MULTI_COMPLETION_FORMAT',
          'mcqFormat',
          'has numbered statements: set mcqFormat to MULTIPLE_COMPLETION?',
        ),
      );
    if (r.answer.keySource === 'NONE' && !r.triage?.humanCheckedBy)
      m.push(
        err(
          'UNCONFIRMED_AI_KEY',
          'answer.keySource',
          'the key has no source and nobody has checked it',
        ),
      );
    if (!r.explanation) m.push(warn('NO_EXPLANATION', 'explanation', 'has no explanation'));
  } else {
    let last = -1;
    r.subQuestions.forEach((s, i) => {
      const at = CQ_LABELS.indexOf(s.label);
      if (at <= last)
        m.push(
          err(
            'CQ_LABEL_ORDER',
            `subQuestions[${i}].label`,
            'labels must be unique and in the order KA, KHA, GA, GHA',
          ),
        );
      last = Math.max(last, at);
    });
    const total = r.subQuestions.reduce((t, s) => t + s.marks, 0);
    if (Math.abs(total - 10) > 1e-9)
      m.push(warn('CQ_MARKS', 'subQuestions', `marks add up to ${total}, not 10`));
  }
  return m;
}

// ───────── the entry point ─────────

/**
 * Validate a parsed import document. Never throws on bad input: every problem becomes a message.
 * Messages carry the row's field path (B.1 criterion 6).
 */
export function validateImportDocument(
  doc: unknown,
  opts: ImportValidateOptions = {},
): ImportDocumentResult {
  const empty = (fileMessages: ImportMessage[]): ImportDocumentResult => ({
    fileMessages,
    header: null,
    stimuli: [],
    records: [],
  });
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc))
    return empty([
      err('FILE_STRUCTURE', '', 'The file must be a JSON object with a "records" list'),
    ]);

  const root = doc as Record<string, unknown>;
  if (root['schemaVersion'] !== IMPORT_SCHEMA_VERSION)
    return empty([
      err(
        'SCHEMA_VERSION',
        'schemaVersion',
        `This file uses schema version ${JSON.stringify(root['schemaVersion'])}; this server reads "${IMPORT_SCHEMA_VERSION}"`,
      ),
    ]);
  if (!(validateHeader as (d: unknown) => boolean)(root)) {
    const msgs = schemaMessages(validateHeader.errors);
    const tooMany = Array.isArray(root['records']) && root['records'].length > IMPORT_MAX_RECORDS;
    return empty(
      tooMany
        ? [
            err(
              'TOO_MANY_RECORDS',
              'records',
              `A file may hold at most ${IMPORT_MAX_RECORDS} records`,
            ),
          ]
        : msgs,
    );
  }
  const header: ImportHeader = {
    schemaVersion: IMPORT_SCHEMA_VERSION,
    batchLabel: typeof root['batchLabel'] === 'string' ? root['batchLabel'] : null,
    mode: root['mode'] as ImportHeader['mode'],
  };

  const rewrite = opts.rewriteText ?? ((s: string) => s);
  const ctx: PrepareContext = opts.resolveAsset ? { resolveAsset: opts.resolveAsset } : {};

  // ── stimuli ──
  const stimuli: ImportStimulusResult[] = [];
  const stimulusByKey = new Map<string, ImportStimulusResult>();
  const rawStimuli = (root['stimuli'] as unknown[] | undefined) ?? [];
  rawStimuli.forEach((raw, index) => {
    const base = `stimuli[${index}]`;
    if (!(validateStimulus as (d: unknown) => boolean)(raw)) {
      const key = (raw as { stimulusKey?: unknown } | null)?.stimulusKey;
      stimuli.push({
        index,
        stimulusKey: typeof key === 'string' ? key : '',
        messages: schemaMessages(validateStimulus.errors, base),
        prepared: null,
      });
      return;
    }
    const def = raw as ImportStimulusDef;
    const messages: ImportMessage[] = [];
    if (stimulusByKey.has(def.stimulusKey))
      messages.push(
        err('STIMULUS_KEY_DUPLICATE', `${base}.stimulusKey`, 'is used by an earlier passage'),
      );
    const body = normalizeText(rewrite(def.body));
    const r = renderRich(body, opts.resolveAsset ? { resolveAsset: opts.resolveAsset } : {});
    for (const i of r.issues)
      messages.push(
        issueToMessage({
          path: `${base}.body`,
          code: i.code,
          message: i.message,
          ...(i.snippet ? { snippet: i.snippet } : {}),
        }),
      );
    if (detectBijoy(body) === 'DETECTED')
      messages.push(
        err(
          'BIJOY_DETECTED',
          `${base}.body`,
          'looks like Bijoy (ANSI) text. Convert it to Unicode first',
        ),
      );
    const ok = !messages.some((x) => x.level === 'ERROR');
    const res: ImportStimulusResult = {
      index,
      stimulusKey: def.stimulusKey,
      messages,
      prepared: ok
        ? {
            titleBn: def.titleBn ? normalizeText(def.titleBn) : null,
            body,
            html: r.html,
            contentHash: stimulusContentHash(
              body,
              r.assets.map((a) => a.sha256),
            ),
            assets: r.assets,
          }
        : null,
    };
    stimuli.push(res);
    if (!stimulusByKey.has(def.stimulusKey)) stimulusByKey.set(def.stimulusKey, res);
  });

  // ── records ──
  const rawRecords = root['records'] as unknown[];
  const results: ImportRecordResult[] = [];
  const keyFirstIndex = new Map<string, number>();
  const members = new Map<string, Array<{ index: number; order: number }>>();

  rawRecords.forEach((raw, index) => {
    const type = (raw as { type?: unknown } | null)?.type;
    const importKey =
      typeof (raw as { importKey?: unknown } | null)?.importKey === 'string'
        ? ((raw as { importKey: string }).importKey as string)
        : '';
    const result: ImportRecordResult = {
      index,
      importKey,
      record: null,
      messages: [],
      prepared: null,
      stimulusKey: null,
    };
    results.push(result);

    if (type !== 'MCQ' && type !== 'CQ') {
      result.messages.push(err('TYPE_INVALID', 'type', 'must be "MCQ" or "CQ"'));
      return;
    }
    const validate = type === 'MCQ' ? validateMcq : validateCq;
    // The board-paper `then` branch is reported by staticChecks, so a record whose only schema
    // failures are those still continues to the content checks.
    const schemaOk = (validate as (d: unknown) => boolean)(raw);
    const schemaErrors = schemaOk ? [] : schemaMessages(validate.errors);
    if (schemaErrors.length > 0) {
      result.messages.push(...schemaErrors);
      return;
    }
    const rec = raw as ImportRecord;
    result.record = rec;
    result.messages.push(...staticChecks(rec));

    const firstSeen = keyFirstIndex.get(rec.importKey);
    if (firstSeen !== undefined)
      result.messages.push(
        err(
          'IMPORT_KEY_DUPLICATE_IN_FILE',
          'importKey',
          `is already used by row ${firstSeen + 1} of this file`,
        ),
      );
    else keyFirstIndex.set(rec.importKey, index);

    // stimulus link
    let stimulusHash: string | null = null;
    if (rec.stimulus) {
      if (rec.type !== 'MCQ') {
        result.messages.push(
          err('STIMULUS_NOT_MCQ', 'stimulus', 'only an MCQ can belong to a passage'),
        );
      } else {
        const link = rec.stimulus as { stimulusKey: string; order: number };
        result.stimulusKey = link.stimulusKey;
        const s = stimulusByKey.get(link.stimulusKey);
        if (!s)
          result.messages.push(
            err(
              'STIMULUS_MISSING',
              'stimulus.stimulusKey',
              `no passage "${link.stimulusKey}" is declared in "stimuli"`,
            ),
          );
        else if (!s.prepared)
          result.messages.push(
            err(
              'STIMULUS_INVALID',
              'stimulus.stimulusKey',
              'its passage has errors; fix the passage first',
            ),
          );
        else stimulusHash = s.prepared.contentHash;
        const list = members.get(link.stimulusKey) ?? [];
        list.push({ index, order: link.order });
        members.set(link.stimulusKey, list);
      }
    }

    // content (normalize → render → hashes)
    const prep = prepareQuestionVersion(toContent(rewriteRecord(rec, rewrite), stimulusHash), ctx);
    for (const i of prep.issues) result.messages.push(issueToMessage(i));
    if (prep.version && !result.messages.some((x) => x.level === 'ERROR'))
      result.prepared = opts.discardHtml ? withoutHtml(prep.version) : prep.version;
  });

  // ── passage cross-checks ──
  for (const [key, list] of members) {
    const orders = list.map((x) => x.order).sort((a, b) => a - b);
    const gapFree = orders.every((o, i) => o === i + 1);
    if (!gapFree)
      for (const mem of list)
        results[mem.index]?.messages.push(
          err(
            'STIMULUS_ORDER',
            'stimulus.order',
            `orders of passage "${key}" must be 1, 2, 3… with no gaps or repeats`,
          ),
        );
  }
  for (const s of stimuli) {
    if (s.stimulusKey && !members.has(s.stimulusKey))
      s.messages.push(
        err('STIMULUS_UNUSED', `stimuli[${s.index}]`, 'no question uses this passage'),
      );
  }
  // A record that gained an ERROR after preparation must not look prepared.
  for (const r of results) if (r.messages.some((m) => m.level === 'ERROR')) r.prepared = null;

  return { fileMessages: [], header, stimuli, records: results };
}
