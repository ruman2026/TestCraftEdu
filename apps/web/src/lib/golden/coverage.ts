import { detectBijoy } from '@hsc/content-format';
import type { GoldenRecord, GoldenSet } from './load';

// PRD N.3 coverage, expressed as structural predicates over the loaded dataset. The check reads the records,
// not a hand-kept list, so it cannot claim coverage the data does not have, and it applies unchanged to the
// real 50 questions.

/** Every text field of a record that can hold rich text. */
export function textsOf(r: GoldenRecord): string[] {
  const out = [r.stem, ...(r.options ?? []).map((o) => o.text)];
  for (const s of r.subQuestions ?? []) out.push(s.prompt);
  return out;
}

export function hasAlpha(file: string, buf: Buffer): boolean {
  if (file.endsWith('.png')) {
    const colorType = buf[25];
    return colorType === 4 || colorType === 6 || buf.includes(Buffer.from('tRNS'));
  }
  if (file.endsWith('.webp')) {
    // VP8X extended header: bit 4 of the flags byte at offset 20 = alpha.
    return buf.subarray(12, 16).toString('ascii') === 'VP8X' && ((buf[20] ?? 0) & 0x10) !== 0;
  }
  return false;
}

export interface N3Item {
  id: string;
  /** What N.3 asks for, in words. */
  need: string;
  /** Records (by importKey) that satisfy it; the item is covered when `min` or more are returned. */
  find: (set: GoldenSet) => string[];
  min: number;
}

const keys = (rs: GoldenRecord[]) => rs.map((r) => r.importKey);
const allText = (r: GoldenRecord) => textsOf(r).join('\n');
const withText = (re: RegExp) => (set: GoldenSet) =>
  keys(set.doc.records.filter((r) => re.test(allText(r))));
const pickDoc = (set: GoldenSet, f: (r: GoldenRecord) => boolean) =>
  keys(set.doc.records.filter(f));

export const N3_ITEMS: readonly N3Item[] = [
  { id: 'bengali-conjuncts-zwj', need: 'conjuncts with ZWJ', min: 1, find: withText(/\u200d/) },
  { id: 'bengali-conjuncts-zwnj', need: 'conjuncts with ZWNJ', min: 1, find: withText(/\u200c/) },
  {
    id: 'yrh-composed',
    need: 'য়/ড়/ঢ় composed (U+09DF, U+09DC, U+09DD)',
    min: 1,
    find: withText(/[\u09df\u09dc\u09dd]/),
  },
  {
    id: 'yrh-decomposed',
    need: 'য়/ড়/ঢ় decomposed (base + nukta)',
    min: 1,
    find: withText(/[\u09af\u09a1\u09a2]\u09bc/),
  },
  {
    id: 'digits-bengali-and-english',
    need: 'Bengali and English digits',
    min: 1,
    find: (s) =>
      keys(
        s.doc.records.filter((r) => /[\u09e6-\u09ef]/.test(allText(r)) && /[0-9]/.test(allText(r))),
      ),
  },
  { id: 'katex-fraction', need: 'inline KaTeX fraction', min: 1, find: withText(/\$[^$]*\\frac/) },
  { id: 'katex-vector', need: 'KaTeX vector', min: 1, find: withText(/\\vec\{/) },
  { id: 'katex-display', need: 'display KaTeX ($$)', min: 1, find: withText(/\$\$/) },
  { id: 'katex-integral', need: 'KaTeX integral', min: 1, find: withText(/\\int/) },
  { id: 'katex-matrix', need: 'KaTeX matrix', min: 1, find: withText(/\\begin\{[bp]?matrix\}/) },
  { id: 'mhchem', need: 'mhchem equation', min: 1, find: withText(/\\ce\{/) },
  {
    id: 'mhchem-states',
    need: 'mhchem with states',
    min: 1,
    find: withText(/\\ce\{[^}]*\((s|l|g|aq)\)/),
  },
  {
    id: 'mhchem-arrows',
    need: 'mhchem with arrows',
    min: 1,
    find: withText(/\\ce\{[^}]*(->|<=>)/),
  },
  {
    id: 'mhchem-charges',
    need: 'mhchem with charges',
    min: 1,
    find: withText(/\\ce\{[^}]*(\^[0-9]*[+-]|[A-Za-z][0-9]?[+-](\s|\}))/),
  },
  {
    id: 'diagram-raster',
    need: 'a raster diagram image',
    min: 1,
    find: withText(/!\[[^\]]*\]\(asset:[^)]*\.(webp|png|jpe?g)\)/),
  },
  {
    id: 'diagram-svg',
    need: 'an SVG image',
    min: 1,
    find: withText(/!\[[^\]]*\]\(asset:[^)]*\.svg\)/),
  },
  {
    id: 'raster-with-transparency',
    need: 'a raster diagram that keeps its alpha channel',
    min: 1,
    find: (s) =>
      Object.entries(s.assets)
        .filter(([f, b]) => f.startsWith('assets/web/') && hasAlpha(f, b))
        .map(([f]) => f),
  },
  { id: 'table', need: 'a table', min: 1, find: withText(/\|\s*-{3,}\s*\|/) },
  {
    id: 'mcq-6-options',
    need: '6-option MCQ',
    min: 1,
    find: (s) => pickDoc(s, (r) => r.type === 'MCQ' && r.options?.length === 6),
  },
  {
    id: 'mcq-formula-only-options',
    need: 'MCQ whose options are only formulas',
    min: 1,
    find: (s) =>
      pickDoc(
        s,
        (r) =>
          r.type === 'MCQ' &&
          (r.options ?? []).length >= 4 &&
          (r.options ?? []).every((o) => /^\$[^$]+\$$/.test(o.text.trim())),
      ),
  },
  {
    id: 'cq-four-sub-with-figure',
    need: 'CQ with four sub-questions and a figure',
    min: 1,
    find: (s) =>
      pickDoc(
        s,
        (r) =>
          r.type === 'CQ' && r.subQuestions?.length === 4 && /!\[[^\]]*\]\(asset:/.test(r.stem),
      ),
  },
  {
    id: 'cq-nonstandard-marks',
    need: 'CQ with non-standard marks',
    min: 1,
    find: (s) =>
      pickDoc(
        s,
        (r) =>
          r.type === 'CQ' && (r.subQuestions ?? []).map((q) => q.marks).join(',') !== '1,2,3,4',
      ),
  },
  {
    id: 'stimulus-group-3-with-figure',
    need: 'a passage group of 3 MCQs sharing one stimulus with a figure',
    min: 3,
    find: (s) => {
      const withFigure = new Set(
        (s.doc.stimuli ?? [])
          .filter((st) => /!\[[^\]]*\]\(asset:/.test(st.body))
          .map((st) => st.stimulusKey),
      );
      const by = new Map<string, string[]>();
      for (const r of s.doc.records)
        if (r.type === 'MCQ' && r.stimulus && withFigure.has(r.stimulus.stimulusKey))
          by.set(r.stimulus.stimulusKey, [...(by.get(r.stimulus.stimulusKey) ?? []), r.importKey]);
      return [...by.values()].find((v) => v.length >= 3) ?? [];
    },
  },
  {
    id: 'multiple-completion',
    need: 'two multiple-completion MCQs with i/ii/iii statements',
    min: 2,
    find: (s) =>
      pickDoc(
        s,
        (r) =>
          r.mcqFormat === 'MULTIPLE_COMPLETION' && /^i\. /m.test(r.stem) && /^iii\. /m.test(r.stem),
      ),
  },
  {
    id: 'exam-only',
    need: 'an examOnly question',
    min: 1,
    find: (s) => pickDoc(s, (r) => r.examOnly === true),
  },
  {
    id: 'all-boards-appearance',
    need: 'an ALL_BOARDS combined paper appearance',
    min: 1,
    find: (s) => pickDoc(s, (r) => (r.appearances ?? []).some((a) => a.body === 'ALL_BOARDS')),
  },
  {
    id: 'short-syllabus-appearance',
    need: 'a short-syllabus paper appearance',
    min: 1,
    find: (s) => pickDoc(s, (r) => (r.appearances ?? []).some((a) => Boolean(a.syllabusVariant))),
  },
  {
    id: 'family-different-answers',
    need: 'two family members with different correct answers',
    min: 2,
    find: (s) => {
      const by = new Map<string, GoldenRecord[]>();
      for (const r of s.doc.records)
        if (r.family) by.set(r.family.familyKey, [...(by.get(r.family.familyKey) ?? []), r]);
      for (const m of by.values())
        if (new Set(m.map((r) => r.answer?.correctOption)).size > 1) return keys(m);
      return [];
    },
  },
  {
    id: 'three-appearances',
    need: 'one question with three appearances across boards and years',
    min: 1,
    find: (s) =>
      pickDoc(s, (r) => {
        const a = r.appearances ?? [];
        return (
          a.length >= 3 &&
          new Set(a.map((x) => x.body)).size >= 2 &&
          new Set(a.map((x) => x.year)).size >= 2
        );
      }),
  },
  {
    id: 'unmapped-board-question',
    need: 'an unmapped board question',
    min: 1,
    find: (s) =>
      pickDoc(s, (r) => (r.mappings ?? []).length === 0 && (r.appearances ?? []).length > 0),
  },
  {
    id: 'two-mappings',
    need: 'a question with two mappings',
    min: 1,
    find: (s) => pickDoc(s, (r) => (r.mappings ?? []).length === 2),
  },
  {
    id: 'english-language',
    need: 'an English-language question',
    min: 1,
    find: (s) => pickDoc(s, (r) => r.language === 'EN'),
  },
  {
    id: 'bijoy-input-rejected',
    need: 'a Bijoy-encoded input (negative file the importer rejects)',
    min: 1,
    find: (s) =>
      Object.entries(s.negative)
        .filter(([, doc]) =>
          ((doc as { records?: GoldenRecord[] }).records ?? []).some(
            (r) => detectBijoy(r.stem) === 'DETECTED',
          ),
        )
        .map(([name]) => name),
  },
];

export function uncovered(set: GoldenSet): Array<{ id: string; need: string; found: number }> {
  return N3_ITEMS.map((i) => ({ id: i.id, need: i.need, found: i.find(set).length })).filter(
    (r, idx) => r.found < (N3_ITEMS[idx]?.min ?? 1),
  );
}
