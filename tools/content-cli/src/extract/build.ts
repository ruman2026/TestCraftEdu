import {
  detectBijoy,
  digitsToAscii,
  normalizeText,
  renderRich,
  stripOptionLabel,
} from '@hsc/content-format';
import type { PageItem, PageReply } from './schema';

export interface Warn {
  code: string;
  text: string;
}

export type FigureTarget =
  | { kind: 'stem' }
  | { kind: 'stimulus' }
  | { kind: 'option'; n: number }
  | { kind: 'sub'; label: string };

export interface DFigure {
  page: number;
  box: number[];
  altBn: string;
  target: FigureTarget;
  /** 1-based, per owner, ordered by page then position: the number in `<key>-fig<N>.png`. */
  n: number;
  flags: string[];
  /** Filled by the cropping step. */
  file?: string;
  width?: number;
  height?: number;
}

export interface DMcq {
  kind: 'MCQ';
  key: string;
  number: string | null;
  pages: number[];
  stem: string;
  options: string[];
  multiple: boolean;
  printedKey: number | null;
  stimulusKey: string | null;
  stimulusOrder: number | null;
  figures: DFigure[];
  warnings: Warn[];
}
export interface DCq {
  kind: 'CQ';
  key: string;
  number: string | null;
  pages: number[];
  stem: string;
  subs: Array<{ label: string; prompt: string; marks: number | null }>;
  figures: DFigure[];
  warnings: Warn[];
}
export interface DStim {
  kind: 'STIMULUS';
  key: string;
  pages: number[];
  title: string | null;
  text: string;
  figures: DFigure[];
  warnings: Warn[];
}
export interface Draft {
  mcq: DMcq[];
  cq: DCq[];
  stimuli: DStim[];
  /** Problems that belong to no single row (page-level). */
  notes: Warn[];
}

export interface BuildContext {
  board?: string;
  year?: string;
  subject?: string;
  paper?: string;
  /** Used only to build keys when the paper metadata is not given. */
  inputSha: string;
  /** Set only when the operator passed `--key-source`: printed keys are filled only then. */
  keySource?: 'BOARD_OFFICIAL' | 'BOOK_KEY' | 'TEAM';
}

export interface PageResult {
  page: number;
  reply: PageReply;
}

// ───────── helpers ─────────
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
const LABELS: Record<string, string> = { ক: 'KA', খ: 'KHA', গ: 'GA', ঘ: 'GHA' };
const BN_OF: Record<string, string> = { KA: 'ক', KHA: 'খ', GA: 'গ', GHA: 'ঘ' };
export const bnLabel = (l: string) => BN_OF[l] ?? l;
const BENGALI = /[\u0980-\u09FF]/;
const LEADING_NUMBER = /^\s*(?:প্রশ্ন\s*)?[\d০-৯]+\s*[।.)]\s*/u;
const clean = (s: string | null | undefined) => normalizeText(s ?? '');

/** ক/খ/গ/ঘ, a/b/c/d (any case) or a digit → 1..6, else null. */
export function parseKey(v: string | number | null | undefined): number | null {
  if (v == null) return null;
  const t = digitsToAscii(String(v).trim()).replace(/[().\s]/g, '');
  const bn = ['ক', 'খ', 'গ', 'ঘ'].indexOf(t);
  if (bn >= 0) return bn + 1;
  const la = ['a', 'b', 'c', 'd', 'e', 'f'].indexOf(t.toLowerCase());
  if (la >= 0) return la + 1;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 && n <= 6 ? n : null;
}

const qNumber = (n: string | number | null | undefined): string | null => {
  const t = digitsToAscii(String(n ?? '')).replace(/[^0-9A-Za-z]/g, '');
  return t || null;
};

const numberOrNull = (v: string | number | null | undefined): number | null => {
  if (v == null || v === '') return null;
  const n = Number(digitsToAscii(String(v)));
  return Number.isFinite(n) ? n : null;
};

// ───────── stitching pages (continuation flags) ─────────
type FigWithPage = PageItem extends infer I ? (I extends { figures: infer F } ? F : never) : never;
type Raw = PageItem & { pages: number[]; figs: Array<FigWithPage[number] & { page: number }> };

const joinText = (a: string | null | undefined, b: string | null | undefined) =>
  [a, b].filter((x) => x && x.trim()).join('\n');

function merge(a: Raw, b: Raw): void {
  a.pages.push(...b.pages);
  a.figs.push(...b.figs);
  if (a.kind === 'MCQ' && b.kind === 'MCQ') {
    a.stem = joinText(a.stem, b.stem);
    a.options = [...a.options, ...b.options];
    a.printedKey ??= b.printedKey;
    a.mcqFormat ??= b.mcqFormat;
  } else if (a.kind === 'CQ' && b.kind === 'CQ') {
    a.stem = joinText(a.stem, b.stem);
    for (const s of b.subQuestions) {
      const same = s.label
        ? a.subQuestions.find((x) => x.label === s.label)
        : a.subQuestions[a.subQuestions.length - 1];
      if (same) {
        same.prompt = joinText(same.prompt, s.prompt);
        same.marks ??= s.marks;
      } else a.subQuestions.push({ ...s });
    }
  } else if (a.kind === 'STIMULUS' && b.kind === 'STIMULUS') {
    a.text = joinText(a.text, b.text);
  }
  if ('continuesOnNextPage' in a)
    a.continuesOnNextPage = 'continuesOnNextPage' in b ? (b.continuesOnNextPage ?? false) : false;
}

/** Joins an item cut by a page break to its continuation on the next page; reports what could not be joined. */
export function stitch(pages: PageResult[]): { items: Raw[]; notes: Warn[] } {
  const notes: Warn[] = [];
  const out: Raw[] = [];
  const sorted = [...pages].sort((x, y) => x.page - y.page);
  for (const { page, reply } of sorted) {
    for (const it of reply.items) {
      const raw = {
        ...structuredClone(it),
        pages: [page],
        figs: ('figures' in it ? it.figures : []).map((f) => ({ ...f, page })),
      } as Raw;
      const cont = 'continuesFromPreviousPage' in it && it.continuesFromPreviousPage;
      if (cont) {
        const prev = out[out.length - 1];
        if (
          prev &&
          prev.kind === raw.kind &&
          prev.pages[prev.pages.length - 1] === page - 1 &&
          prev.kind !== 'ANSWER_KEY'
        ) {
          merge(prev, raw);
          continue;
        }
        notes.push({
          code: 'CONTINUATION_ORPHAN',
          text: `page ${page} starts with the rest of an item, but the previous page's item is not available (page failed, not selected, or not the same kind): the fragment was kept as its own row`,
        });
      }
      out.push(raw);
    }
  }
  for (const r of out)
    if ('continuesOnNextPage' in r && r.continuesOnNextPage)
      notes.push({
        code: 'TRUNCATED',
        text: `an item on page ${r.pages[r.pages.length - 1]} is cut off at the page end and nothing continues it`,
      });
  return { items: out, notes };
}

// ───────── draft ─────────
function parseTarget(t: string | null | undefined): FigureTarget | null {
  const s = (t ?? '').trim();
  if (!s) return null;
  if (/^stem$/i.test(s)) return { kind: 'stem' };
  if (/^stimulus$/i.test(s)) return { kind: 'stimulus' };
  const opt = /^option\s*[:#]?\s*(\d)$/i.exec(digitsToAscii(s));
  if (opt) return { kind: 'option', n: Number(opt[1]) };
  const sub = /^sub\s*[:#]?\s*(\S+)$/i.exec(s);
  if (sub) {
    const l = LABELS[sub[1]![0]!] ?? sub[1]!.toUpperCase();
    return { kind: 'sub', label: l };
  }
  return null;
}

const altClean = (s: string | null | undefined) =>
  (s ?? '')
    .replace(/[[\]\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function textIssues(
  owner: { warnings: Warn[] },
  field: string,
  text: string,
  bengali: boolean,
): void {
  if (!text) return;
  if (bengali && detectBijoy(text) === 'DETECTED')
    owner.warnings.push({
      code: 'BIJOY_DETECTED',
      text: `${field}: looks like Bijoy (ANSI) text; re-run or fix by hand`,
    });
  const r = renderRich(text);
  for (const i of r.issues)
    if (i.code === 'KATEX_ERROR')
      owner.warnings.push({
        code: /\\ce\{/.test(i.snippet ?? '') ? 'MHCHEM_PARSE' : 'KATEX_PARSE',
        text: `${field}: ${i.message}${i.snippet ? ` (${i.snippet})` : ''}`,
      });
}

export function buildDraft(pages: PageResult[], ctx: BuildContext): Draft {
  const { items, notes } = stitch(pages);
  const draft: Draft = { mcq: [], cq: [], stimuli: [], notes };
  const prefixParts = [ctx.board, ctx.year, ctx.subject, ctx.paper].filter(Boolean) as string[];
  const havePrefix = !!(ctx.board && ctx.year);
  const prefix = havePrefix
    ? slug(prefixParts.map(digitsToAscii).join('-'))
    : `x-${ctx.inputSha.slice(0, 8)}`;
  const used = new Set<string>();
  const uniqueKey = (base: string, w: Warn[]) => {
    let k = base.length >= 6 ? base : `${base}-xxxxxx`.slice(0, 12);
    k = k.slice(0, 78).replace(/-+$/, '');
    if (!used.has(k)) return (used.add(k), k);
    for (let i = 2; ; i++) {
      const c = `${k}-dup${i}`;
      if (!used.has(c)) {
        used.add(c);
        w.push({
          code: 'NUMBER_DUPLICATE',
          text: `question number appears twice; this one got key ${c}`,
        });
        return c;
      }
    }
  };
  const seq = { mcq: 0, cq: 0, stim: 0 };
  const stimByPage = new Map<string, DStim>(); // `${page}|${ref}`
  let lastStim: DStim | null = null;
  const members = new Map<string, number>();
  const answerTable: Array<{ number: string; key: number | null; raw: string }> = [];

  const planFigures = (
    it: Raw,
    owner: { figures: DFigure[]; warnings: Warn[] },
    defaultTarget: FigureTarget,
    valid: (t: FigureTarget) => boolean,
  ) => {
    const figs: DFigure[] = it.figs.map((f) => {
      let target = parseTarget(f.target);
      if (!target || !valid(target)) {
        owner.warnings.push({
          code: 'TARGET_DEFAULTED',
          text: `a figure on page ${f.page} named target "${f.target ?? ''}", which does not exist here; it was attached to the ${defaultTarget.kind}`,
        });
        target = defaultTarget;
      }
      const alt = altClean(f.altBn);
      if (!alt)
        owner.warnings.push({
          code: 'ALT_MISSING',
          text: `figure on page ${f.page} has no Bengali description: write one in image_alt_bn`,
        });
      else if (!BENGALI.test(alt))
        owner.warnings.push({
          code: 'ALT_NOT_BENGALI',
          text: `figure on page ${f.page}: the description is not Bengali`,
        });
      return { page: f.page, box: f.box_2d, altBn: alt, target, n: 0, flags: [] };
    });
    figs.sort(
      (a, b) =>
        a.page - b.page || (a.box[0] ?? 0) - (b.box[0] ?? 0) || (a.box[1] ?? 0) - (b.box[1] ?? 0),
    );
    figs.forEach((f, i) => (f.n = i + 1));
    owner.figures = figs;
  };

  for (const it of items) {
    const page = it.pages[0]!;
    if (it.kind === 'ANSWER_KEY') {
      for (const e of it.entries)
        answerTable.push({
          number: qNumber(e.number) ?? '',
          key: parseKey(e.key),
          raw: String(e.key),
        });
      continue;
    }
    if (it.kind === 'STIMULUS') {
      seq.stim++;
      const warnings: Warn[] = [];
      const st: DStim = {
        kind: 'STIMULUS',
        key: uniqueKey(`${prefix}-stim-${seq.stim}`, warnings),
        pages: it.pages,
        title: clean(it.title) || null,
        text: clean(it.text),
        figures: [],
        warnings,
      };
      planFigures(it, st, { kind: 'stimulus' }, (t) => t.kind === 'stimulus' || t.kind === 'stem');
      st.figures.forEach((f) => (f.target = { kind: 'stimulus' }));
      if (!st.text) warnings.push({ code: 'EMPTY_TEXT', text: 'the passage text is empty' });
      textIssues(st, 'text', st.text, true);
      stimByPage.set(`${page}|${(it.ref ?? '').toLowerCase()}`, st);
      lastStim = st;
      draft.stimuli.push(st);
      continue;
    }
    if (it.kind === 'MCQ') {
      seq.mcq++;
      const warnings: Warn[] = [];
      const number = qNumber(it.number);
      if (!number)
        warnings.push({ code: 'NUMBER_MISSING', text: 'no printed question number was read' });
      const q = number ?? `n${seq.mcq}`;
      const key = uniqueKey(
        havePrefix
          ? slug([...prefixParts.map(digitsToAscii), 'MCQ', q].join('-'))
          : `${prefix}-mcq-${q}`,
        warnings,
      );
      const stem = clean(it.stem).replace(LEADING_NUMBER, '');
      const options = it.options.map((o) => stripOptionLabel(clean(o)));
      options.forEach(
        (o, i) =>
          o === '' && warnings.push({ code: 'EMPTY_OPTION', text: `option ${i + 1} is empty` }),
      );
      if (options.length < 2)
        warnings.push({
          code: 'OPTION_COUNT',
          text: `${options.length} option(s) were read (an MCQ needs 2 to 6)`,
        });
      if (options.length > 6)
        warnings.push({
          code: 'OPTION_COUNT',
          text: `${options.length} options were read (6 is the most)`,
        });
      const statementLines = stem
        .split('\n')
        .filter((l) => /^\s*(?:i|ii|iii|iv|v|vi)\.\s/.test(l)).length;
      const multiple = it.mcqFormat === 'MULTIPLE_COMPLETION' || statementLines >= 2;
      let stimulusKey: string | null = null;
      let stimulusOrder: number | null = null;
      if (it.stimulusRef || it.stimulusFromPreviousPage) {
        const hit = it.stimulusRef
          ? stimByPage.get(`${page}|${it.stimulusRef.toLowerCase()}`)
          : undefined;
        const st = hit ?? lastStim;
        if (st) {
          if (!hit)
            warnings.push({
              code: 'STIMULUS_REF_FALLBACK',
              text: `stimulus "${it.stimulusRef ?? ''}" was not found on this page; the latest passage (${st.key}) was used: check it`,
            });
          stimulusKey = st.key;
          stimulusOrder = (members.get(st.key) ?? 0) + 1;
          members.set(st.key, stimulusOrder);
        } else
          warnings.push({
            code: 'STIMULUS_MISSING',
            text: 'the question refers to a passage that was not found',
          });
      }
      const printed = parseKey(it.printedKey);
      if (it.printedKey != null && printed === null)
        warnings.push({
          code: 'PRINTED_KEY_UNREADABLE',
          text: `printed key "${String(it.printedKey)}" is not ক/খ/গ/ঘ or 1-6`,
        });
      const mcq: DMcq = {
        kind: 'MCQ',
        key,
        number,
        pages: it.pages,
        stem,
        options,
        multiple,
        printedKey: printed,
        stimulusKey,
        stimulusOrder,
        figures: [],
        warnings,
      };
      planFigures(
        it,
        mcq,
        { kind: 'stem' },
        (t) =>
          t.kind === 'stem' ||
          (t.kind === 'option' && t.n >= 1 && t.n <= Math.max(options.length, 1)),
      );
      textIssues(mcq, 'stem', stem, true);
      options.forEach((o, i) => textIssues(mcq, `option ${i + 1}`, o, true));
      draft.mcq.push(mcq);
      continue;
    }
    // CQ
    seq.cq++;
    const warnings: Warn[] = [];
    const number = qNumber(it.number);
    if (!number)
      warnings.push({ code: 'NUMBER_MISSING', text: 'no printed question number was read' });
    const q = number ?? `n${seq.cq}`;
    const key = uniqueKey(
      havePrefix
        ? slug([...prefixParts.map(digitsToAscii), 'CQ', q].join('-'))
        : `${prefix}-cq-${q}`,
      warnings,
    );
    const subs = it.subQuestions.map((s) => {
      const first = (s.label ?? '').trim()[0] ?? '';
      const label = LABELS[first] ?? (s.label ?? '').trim().toUpperCase();
      const marks = numberOrNull(s.marks);
      if (!['KA', 'KHA', 'GA', 'GHA'].includes(label))
        warnings.push({
          code: 'SUB_LABEL',
          text: `sub-question label "${s.label ?? ''}" is not ক/খ/গ/ঘ`,
        });
      if (marks === null)
        warnings.push({
          code: 'SUB_MARKS_MISSING',
          text: `marks for ${s.label ?? '?'} were not printed: fill sub_marks (usually ক১ খ২ গ৩ ঘ৪)`,
        });
      const prompt = clean(s.prompt);
      if (!prompt)
        warnings.push({ code: 'EMPTY_TEXT', text: `the prompt of ${s.label ?? '?'} is empty` });
      return { label, prompt, marks };
    });
    if (!subs.length)
      warnings.push({ code: 'NO_SUBQUESTIONS', text: 'no sub-questions were read' });
    const cq: DCq = {
      kind: 'CQ',
      key,
      number,
      pages: it.pages,
      stem: clean(it.stem).replace(LEADING_NUMBER, ''),
      subs,
      figures: [],
      warnings,
    };
    planFigures(
      it,
      cq,
      { kind: 'stem' },
      (t) => t.kind === 'stem' || (t.kind === 'sub' && subs.some((s) => s.label === t.label)),
    );
    textIssues(cq, 'stem', cq.stem, true);
    subs.forEach((s) => textIssues(cq, `${bnLabel(s.label)} prompt`, s.prompt, true));
    draft.cq.push(cq);
  }

  // printed answer tables apply to MCQs of the same number
  for (const a of answerTable) {
    const target = draft.mcq.find((m) => m.number === a.number);
    if (!a.number || !target)
      draft.notes.push({
        code: 'ANSWER_TABLE_UNMATCHED',
        text: `printed key for question "${a.number}" matches no MCQ`,
      });
    else if (a.key === null)
      target.warnings.push({
        code: 'PRINTED_KEY_UNREADABLE',
        text: `printed key "${a.raw}" is not ক/খ/গ/ঘ or 1-6`,
      });
    else if (target.printedKey !== null && target.printedKey !== a.key) {
      target.warnings.push({
        code: 'PRINTED_KEY_CONFLICT',
        text: 'the answer table and the question page print different keys; the key was left blank',
      });
      target.printedKey = null;
    } else target.printedKey = a.key;
  }
  for (const m of draft.mcq) {
    if (m.printedKey !== null && !ctx.keySource) {
      m.warnings.push({
        code: 'PRINTED_KEY_IGNORED',
        text: `the page prints key ${m.printedKey}, but no --key-source was given, so it was not filled in`,
      });
      m.printedKey = null;
    }
  }
  for (const st of draft.stimuli)
    if (!members.get(st.key))
      st.warnings.push({
        code: 'STIMULUS_UNUSED',
        text: 'no MCQ uses this passage (the import would reject it)',
      });
  return draft;
}
