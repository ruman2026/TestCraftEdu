// Regenerates fixtures/golden/sample/ (records.json, manifest.json, assets/, negative/).
//   node fixtures/golden/build-sample.mjs
//
// STRUCTURAL FIXTURE, NOT CONTENT. Every stem, option, note and answer below is placeholder text written by a
// developer to exercise the PRD N.3 shapes (Bengali conjuncts, KaTeX, mhchem, figures, passage groups, ...).
// Answer keys are arbitrary. Nothing here is academic content and nothing is verified (CLAUDE.md hard rule).
// The 50 real hand-checked questions replace it from fixtures/golden/real/ (git-ignored), see README.md.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'sample');
// sharp is a dependency of tools/content-cli (the only package that processes images offline).
const sharp = createRequire(path.join(here, '../../tools/content-cli/package.json'))('sharp');

const TAG = 'golden-sample';
const NOTE = 'Golden structural fixture: placeholder text, arbitrary key, not verified';

// ───────── assets (plain shapes: no academic content) ─────────
const circleSvg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// Semi-transparent shapes on a fully transparent canvas: proves alpha survives WebP (PRD N.4.1 #19).
const alphaSvg = circleSvg(
  640,
  400,
  '<circle cx="200" cy="200" r="150" fill="#1d4ed8" fill-opacity="0.45"/>' +
    '<rect x="260" y="80" width="300" height="240" fill="#dc2626" fill-opacity="0.35"/>' +
    '<line x1="40" y1="360" x2="600" y2="40" stroke="#111827" stroke-width="6"/>',
);
const figSvg = circleSvg(
  640,
  360,
  '<rect width="640" height="360" fill="#f3f4f6"/>' +
    '<polygon points="120,300 320,60 520,300" fill="#16a34a" fill-opacity="0.8"/>' +
    '<circle cx="320" cy="200" r="40" fill="#f59e0b"/>',
);
const diagramSvg = circleSvg(
  480,
  300,
  '<rect x="20" y="20" width="440" height="260" fill="none" stroke="#111827" stroke-width="4"/>' +
    '<path d="M40 240 C 140 20, 340 20, 440 240" fill="none" stroke="#2563eb" stroke-width="5"/>' +
    '<circle cx="240" cy="95" r="14" fill="#dc2626"/>',
);

const png = (svg) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
const webp = (svg) => sharp(Buffer.from(svg)).webp({ quality: 82, alphaQuality: 100 }).toBuffer();

const files = {
  'assets/original/diagram-alpha.png': await png(alphaSvg),
  'assets/web/diagram-alpha.webp': await webp(alphaSvg),
  'assets/original/stim-figure.png': await png(figSvg),
  'assets/web/stim-figure.webp': await webp(figSvg),
  'assets/original/diagram-vector.svg': Buffer.from(diagramSvg),
  'assets/web/diagram-vector.svg': Buffer.from(diagramSvg),
};

const manifestFiles = [];
for (const [p, buf] of Object.entries(files)) {
  const isSvg = p.endsWith('.svg');
  const meta = isSvg ? null : await sharp(buf).metadata();
  manifestFiles.push({
    path: p,
    sha256: createHash('sha256').update(buf).digest('hex'),
    bytes: buf.length,
    width: isSvg ? null : meta.width,
    height: isSvg ? null : meta.height,
    derivedFrom: p.startsWith('assets/web/')
      ? p.replace('assets/web/', 'assets/original/').replace(/\.webp$/, '.png')
      : null,
  });
}
const manifest = { cliVersion: 'golden-sample', katexVersion: 'n/a', files: manifestFiles };

// ───────── records ─────────
const ZWJ = '\u200d';
const ZWNJ = '\u200c';
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const bnNum = (n) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

const img = (alt, file) => `![${alt}](asset:file:assets/web/${file})`;
const opts = (n) =>
  ['প্রথম', 'দ্বিতীয়', 'তৃতীয়', 'চতুর্থ', 'পঞ্চম', 'ষষ্ঠ']
    .slice(0, n)
    .map((w) => ({ text: `[নমুনা] ${w} বিকল্প` }));

let counter = 0;
const keyOf = (slug) => `${TAG}-${String(counter).padStart(2, '0')}-${slug}`;
const label = () => `[নমুনা ${bnNum(counter)}]`;

const mapPhy = (chapter, topic) => ({
  subject: 'PHY',
  paper: 1,
  chapter,
  ...(topic ? { topic } : {}),
  primary: true,
});
const mapChe = { subject: 'CHEM', paper: 2, chapter: 1, primary: true };
const board = (body, year, section, extra = {}) => ({
  body,
  examKind: 'HSC_BOARD',
  year,
  subject: extra.subject ?? 'PHY',
  paper: extra.paper ?? 1,
  section,
  set: null,
  questionNumber: String(counter),
  sortKey: counter,
  citation: `${NOTE} (${body} ${year})`,
  ...(extra.syllabusVariant ? { syllabusVariant: extra.syllabusVariant } : {}),
});

const explanation = (extra = {}) => ({
  tier: 1,
  concept: `[নমুনা — যাচাই করা হয়নি] ধারণা ${bnNum(counter)}`,
  reasoning: '[নমুনা — যাচাই করা হয়নি] যুক্তি',
  origin: 'HUMAN',
  ...extra,
});

function mcq(slug, o) {
  counter++;
  return {
    importKey: keyOf(slug),
    type: 'MCQ',
    language: o.language ?? 'BN',
    isSample: true,
    ...(o.mcqFormat ? { mcqFormat: o.mcqFormat } : {}),
    ...(o.stimulus ? { stimulus: o.stimulus } : {}),
    ...(o.examOnly ? { examOnly: true } : {}),
    stem: typeof o.stem === 'function' ? o.stem(label()) : o.stem,
    options: o.options ?? opts(4),
    answer: { correctOption: o.correct ?? 1, keySource: 'TEAM' },
    explanation: explanation(o.explanation),
    mappings: o.mappings ?? [mapPhy(1, 'kinetic-energy')],
    appearances: typeof o.appearances === 'function' ? o.appearances() : (o.appearances ?? []),
    ...(o.family ? { family: o.family } : {}),
    ...(o.assets ? { assets: o.assets } : {}),
    rights: { rightsStatus: 'ORIGINAL', sourceType: 'TEAM_ORIGINAL', sourceNote: NOTE },
  };
}
function cq(slug, o) {
  counter++;
  return {
    importKey: keyOf(slug),
    type: 'CQ',
    language: 'BN',
    isSample: true,
    stem: typeof o.stem === 'function' ? o.stem(label()) : o.stem,
    subQuestions: o.subQuestions,
    mappings: o.mappings ?? [mapPhy(1)],
    appearances: typeof o.appearances === 'function' ? o.appearances() : (o.appearances ?? []),
    ...(o.assets ? { assets: o.assets } : {}),
    rights: { rightsStatus: 'ORIGINAL', sourceType: 'TEAM_ORIGINAL', sourceNote: NOTE },
  };
}
const dha25 = () => [board('DHA', 2025, 'MCQ')];
const sub = (l, marks, level) => ({
  label: l,
  prompt: `[নমুনা] উপপ্রশ্ন (${marks} নম্বর)`,
  marks,
  cognitiveLevel: level,
  answer: { text: `[নমুনা — যাচাই করা হয়নি] উত্তর (${l})`, origin: 'HUMAN' },
});

const stimKey = `${TAG}-stim-01`;
const records = [
  mcq('conjuncts-zwj-zwnj', {
    stem: (n) => `${n} শব্দগুলো লক্ষ করো: ক্ষ, জ্ঞ, স্ক্র, ন্দ্র, ত্ত্ব, র${ZWJ}্য, ক্${ZWNJ}ষ। কোনটি যুক্তবর্ণ?`,
    appearances: dha25,
  }),
  mcq('yrh-composed-decomposed', {
    stem: (n) =>
      `${n} সংযুক্ত রূপ: \u09df \u09dc \u09dd; ভাঙা রূপ: \u09af\u09bc \u09a1\u09bc \u09a2\u09bc। দুটো কি একই দেখায়?`,
    appearances: dha25,
  }),
  mcq('digits-bn-en', {
    stem: (n) => `${n} সংখ্যা: ১২৩৪৫ এবং 12345; ১২.৫ m/s এবং 12.5 m/s। কোনটি বড়?`,
    appearances: dha25,
  }),
  mcq('katex-inline', {
    stem: (n) =>
      `${n} সূত্র $\\frac{a}{b}$, $\\vec{F} = m\\vec{a}$ এবং $x^{2} + y_{1}$ ইনলাইন দেখাও।`,
    appearances: dha25,
  }),
  mcq('katex-display', {
    stem: (n) =>
      `${n} নিচের সমীকরণ দুটি দেখো:\n\n$$\\int_{0}^{1} x^{2}\\,dx = \\frac{1}{3}$$\n\n$$\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$$`,
    appearances: dha25,
  }),
  mcq('mhchem', {
    stem: (n) =>
      `${n} $\\ce{N2 + 3H2 <=> 2NH3}$, $\\ce{Na+ + Cl- -> NaCl(s)}$, $\\ce{CaCO3(s) ->[\\Delta] CaO(s) + CO2(g)}$, $\\ce{SO4^2-}$`,
    options: [
      { text: '$\\ce{H2O(l)}$' },
      { text: '$\\ce{CO2(g)}$' },
      { text: '$\\ce{NaCl(aq)}$' },
      { text: '$\\ce{Fe^3+}$' },
    ],
    mappings: [mapChe],
    appearances: () => [board('DHA', 2025, 'MCQ', { subject: 'CHEM', paper: 2 })],
  }),
  mcq('diagram-raster-alpha', {
    stem: (n) =>
      `${n} চিত্রটি দেখো (স্বচ্ছ পটভূমি): ${img('স্বচ্ছ ডায়াগ্রাম (নমুনা)', 'diagram-alpha.webp')}`,
    assets: [{ ref: 'file:assets/web/diagram-alpha.webp', altBn: 'স্বচ্ছ ডায়াগ্রাম (নমুনা)' }],
    appearances: dha25,
  }),
  mcq('diagram-svg', {
    stem: (n) => `${n} চিত্রটি দেখো (SVG): ${img('এসভিজি ডায়াগ্রাম (নমুনা)', 'diagram-vector.svg')}`,
    assets: [{ ref: 'file:assets/web/diagram-vector.svg', altBn: 'এসভিজি ডায়াগ্রাম (নমুনা)' }],
    appearances: dha25,
  }),
  mcq('table', {
    stem: (n) =>
      `${n} সারণিটি দেখো:\n\n| ক্রম | মান | একক |\n| --- | --- | --- |\n| ১ | ১০ | m |\n| ২ | ২০ | m |`,
    appearances: dha25,
  }),
  mcq('six-options', {
    stem: (n) => `${n} ছয়টি বিকল্পের প্রশ্ন।`,
    options: opts(6),
    correct: 6,
    appearances: dha25,
  }),
  mcq('formula-only-options', {
    stem: (n) => `${n} সঠিক রাশিটি বেছে নাও।`,
    options: [
      { text: '$\\frac{1}{2}$' },
      { text: '$\\sqrt{2}$' },
      { text: '$\\frac{a^{2}}{b}$' },
      { text: '$\\vec{v}$' },
    ],
    correct: 3,
    appearances: dha25,
  }),
  mcq('multiple-completion-a', {
    mcqFormat: 'MULTIPLE_COMPLETION',
    stem: (n) =>
      `${n} নিচের তথ্যগুলো লক্ষ করো—\ni. প্রথম নমুনা বিবৃতি\nii. দ্বিতীয় নমুনা বিবৃতি\niii. তৃতীয় নমুনা বিবৃতি\nনিচের কোনটি সঠিক?`,
    options: [
      { text: 'i ও ii' },
      { text: 'i ও iii' },
      { text: 'ii ও iii' },
      { text: 'i, ii ও iii' },
    ],
    correct: 4,
    appearances: dha25,
  }),
  mcq('multiple-completion-b', {
    mcqFormat: 'MULTIPLE_COMPLETION',
    stem: (n) =>
      `${n} রাশিগুলো লক্ষ করো—\ni. $\\vec{F} = m\\vec{a}$\nii. $E = \\frac{1}{2}mv^{2}$\niii. নমুনা বিবৃতি\nনিচের কোনটি সঠিক?`,
    options: [
      { text: 'i ও ii' },
      { text: 'i ও iii' },
      { text: 'ii ও iii' },
      { text: 'i, ii ও iii' },
    ],
    correct: 1,
    appearances: dha25,
  }),
  ...[1, 2, 3].map((order) =>
    mcq(`passage-member-${order}`, {
      stimulus: { stimulusKey: stimKey, order },
      stem: (n) => `${n} উদ্দীপক অনুযায়ী নমুনা প্রশ্ন (${bnNum(order)})।`,
      correct: order,
      appearances: dha25,
    }),
  ),
  mcq('exam-only', { stem: (n) => `${n} শুধু মডেল টেস্টের নমুনা প্রশ্ন।`, examOnly: true }),
  mcq('english-language', {
    language: 'EN',
    stem: (n) => `${n.replace('নমুনা', 'Sample')} Which option is the placeholder answer?`,
    options: ['First option', 'Second option', 'Third option', 'Fourth option'].map((text) => ({
      text: `[Sample] ${text}`,
    })),
    explanation: {
      concept: '[Sample, unverified] concept',
      reasoning: '[Sample, unverified] reasoning',
    },
    appearances: dha25,
  }),
  mcq('family-a', {
    stem: (n) => `${n} পরিবারের প্রথম সদস্য।`,
    correct: 1,
    family: { familyKey: `${TAG}-family-01`, variantType: 'REWORDED' },
    appearances: dha25,
  }),
  mcq('family-b', {
    stem: (n) => `${n} পরিবারের দ্বিতীয় সদস্য (ভিন্ন সঠিক উত্তর)।`,
    correct: 3,
    family: { familyKey: `${TAG}-family-01`, variantType: 'REWORDED' },
    appearances: dha25,
  }),
  mcq('three-appearances', {
    stem: (n) => `${n} তিনবার এসেছে (দুই বোর্ড, দুই বছর)।`,
    appearances: () => [
      board('DHA', 2025, 'MCQ'),
      board('RAJ', 2025, 'MCQ'),
      board('DHA', 2023, 'MCQ'),
    ],
  }),
  mcq('unmapped-board-question', {
    stem: (n) => `${n} কোনো অধ্যায়ে ম্যাপ করা নেই।`,
    mappings: [],
    appearances: dha25,
  }),
  mcq('two-mappings', {
    stem: (n) => `${n} দুটি অধ্যায়ে ম্যাপ করা।`,
    mappings: [mapPhy(1, 'kinetic-energy'), { subject: 'PHY', paper: 1, chapter: 2 }],
    appearances: dha25,
  }),
  mcq('all-boards-paper', {
    stem: (n) => `${n} সব বোর্ডের সমন্বিত প্রশ্নপত্রে এসেছে।`,
    appearances: () => [board('ALL_BOARDS', 2024, 'COMBINED')],
  }),
  mcq('short-syllabus-paper', {
    stem: (n) => `${n} সংক্ষিপ্ত সিলেবাসের প্রশ্নপত্রে এসেছে।`,
    appearances: () => [board('DHA', 2022, 'MCQ', { syllabusVariant: 'SHORT_2022' })],
  }),
  cq('cq-four-sub-figure', {
    stem: (n) =>
      `${n} উদ্দীপক: $\\ce{N2 + 3H2 <=> 2NH3}$\n\n${img('স্বচ্ছ ডায়াগ্রাম (নমুনা)', 'diagram-alpha.webp')}`,
    subQuestions: [
      sub('KA', 1, 'KNOWLEDGE'),
      sub('KHA', 2, 'COMPREHENSION'),
      sub('GA', 3, 'APPLICATION'),
      sub('GHA', 4, 'HIGHER_ABILITY'),
    ],
    assets: [{ ref: 'file:assets/web/diagram-alpha.webp', altBn: 'স্বচ্ছ ডায়াগ্রাম (নমুনা)' }],
    mappings: [mapChe],
    appearances: () => [board('DHA', 2025, 'CQ', { subject: 'CHEM', paper: 2 })],
  }),
  cq('cq-nonstandard-marks', {
    stem: (n) => `${n} উদ্দীপক: $v = u + at$`,
    subQuestions: [
      sub('KA', 1, 'KNOWLEDGE'),
      sub('KHA', 2, 'COMPREHENSION'),
      sub('GA', 2, 'APPLICATION'),
      sub('GHA', 3, 'HIGHER_ABILITY'),
    ],
    appearances: () => [board('DHA', 2025, 'CQ')],
  }),
];

const doc = {
  schemaVersion: '1.0',
  mode: 'UPSERT',
  batchLabel: `${TAG} (structural fixture, not verified)`,
  stimuli: [
    {
      stimulusKey: stimKey,
      titleBn: '[নমুনা] উদ্দীপক',
      body: `[নমুনা] উদ্দীপক অনুচ্ছেদ: $\\frac{a}{b}$ এবং $\\ce{H2O}$।\n\n${img('উদ্দীপকের চিত্র (নমুনা)', 'stim-figure.webp')}`,
      assets: [{ ref: 'file:assets/web/stim-figure.webp', altBn: 'উদ্দীপকের চিত্র (নমুনা)' }],
    },
  ],
  records,
};

// Negative files: never imported into the sample database. Tests assert how the importer rejects them.
const negative = {
  // Bijoy-encoded stem (ASCII that renders as Bengali in a legacy font), PRD N.3 and B.1 criterion 7.
  'bijoy-rejected.json': {
    schemaVersion: '1.0',
    mode: 'CREATE_ONLY',
    batchLabel: `${TAG} negative: Bijoy`,
    records: [
      {
        importKey: `${TAG}-neg-bijoy`,
        type: 'MCQ',
        language: 'BN',
        isSample: true,
        stem: 'Avgvi evsjv‡`‡ki Ges wkÿv e¨e¯’v Kxfv‡e Mo‡Z nq?',
        options: [{ text: 'GKwU' }, { text: '`yBwU' }, { text: 'wZbwU' }, { text: 'PviwU' }],
        answer: { correctOption: 1, keySource: 'TEAM' },
      },
    ],
  },
  // Deliberately broken formula: B.1 criterion 6 expects a row error naming the field.
  'broken-formula.json': {
    schemaVersion: '1.0',
    mode: 'CREATE_ONLY',
    batchLabel: `${TAG} negative: broken formula`,
    records: [
      {
        importKey: `${TAG}-neg-formula`,
        type: 'MCQ',
        language: 'BN',
        isSample: true,
        stem: '[নমুনা] ভাঙা সূত্র: $\\frac{1$',
        options: opts(4),
        answer: { correctOption: 1, keySource: 'TEAM' },
      },
    ],
  },
};

// ───────── write ─────────
rmSync(out, { recursive: true, force: true });
for (const [p, buf] of Object.entries(files)) {
  mkdirSync(path.dirname(path.join(out, p)), { recursive: true });
  writeFileSync(path.join(out, p), buf);
}
const json = (v) => `${JSON.stringify(v, null, 2)}\n`;
writeFileSync(path.join(out, 'records.json'), json(doc));
writeFileSync(path.join(out, 'manifest.json'), json(manifest));
writeFileSync(
  path.join(out, 'dataset.json'),
  json({ dataset: 'sample', isSample: true, verified: false, note: NOTE }),
);
for (const [name, v] of Object.entries(negative)) {
  mkdirSync(path.join(out, 'negative'), { recursive: true });
  writeFileSync(path.join(out, 'negative', name), json(v));
}
console.log(`wrote ${records.length} records, ${manifestFiles.length} assets to ${out}`);
