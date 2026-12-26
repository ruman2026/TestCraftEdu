import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { renderRich, type AssetRef } from '@hsc/content-format';
import type {
  FilterOptionsDTO,
  QuestionListItemDTO,
  QuestionPreviewDTO,
} from '@/dto/admin/questions';

// Gallery mock data for ADM-07 / ADM-08 (UI_PAGE_INVENTORY "Preview mock data"). Compiled only with
// NEXT_PUBLIC_PREVIEW=1. The HTML goes through the real `renderRich`, so the gallery shows what the importer
// would store. Images come from the committed sample fixture (a real transparent WebP) as data URIs; if the
// fixture folder is not reachable they fall back to an inline SVG so the gallery never breaks.

function sampleAsset(file: string, mime: string, w: number, h: number): AssetRef {
  const roots = [
    path.resolve(process.cwd(), 'fixtures/golden/sample'),
    path.resolve(process.cwd(), '../../fixtures/golden/sample'),
  ];
  const dir = roots.find((r) => existsSync(path.join(r, 'assets/web', file)));
  const url = dir
    ? `data:${mime};base64,${readFileSync(path.join(dir, 'assets/web', file)).toString('base64')}`
    : `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><circle cx="${w / 3}" cy="${h / 2}" r="${h / 3}" fill="#1d4ed8" fill-opacity="0.45"/></svg>`,
      )}`;
  return { id: file, sha256: '0'.repeat(64), url, widthPx: w, heightPx: h, altText: null };
}
const ASSETS: Record<string, AssetRef> = {
  alpha: sampleAsset('diagram-alpha.webp', 'image/webp', 640, 400),
  fig: sampleAsset('stim-figure.webp', 'image/webp', 640, 360),
  svg: sampleAsset('diagram-vector.svg', 'image/svg+xml', 480, 300),
};
const html = (src: string, mcqFormat?: 'STANDARD' | 'MULTIPLE_COMPLETION') =>
  renderRich(src, { mcqFormat, resolveAsset: (r) => ASSETS[r] ?? null }).html;

const base = {
  language: 'BN' as const,
  isSample: true,
  examOnly: false,
  verification: 'UNVERIFIED' as const,
  versionNo: 1,
  currentVersionNo: 1,
  printedVersionNos: [],
  triage: 'NOT_RUN' as const,
  triageCodes: [],
  mcqFormat: null,
  defaultMarks: 1,
  explanation: null,
  subQuestions: [],
  stimulus: null,
  options: [],
  versions: [
    {
      versionNo: 1,
      changeKind: 'INITIAL',
      changeNote: null,
      createdAt: '2026-12-20T08:00:00.000Z',
      triage: 'NOT_RUN' as const,
      isCurrent: true,
    },
  ],
  mappings: [
    {
      subjectNameBn: 'পদার্থবিজ্ঞান',
      paperNameBn: 'প্রথম পত্র',
      chapterNameBn: 'ভেক্টর',
      topicNameBn: null,
      isPrimary: true,
      source: 'IMPORT' as const,
    },
  ],
  appearances: [
    {
      bodyNameBn: 'ঢাকা',
      examKind: 'HSC_BOARD',
      year: 2025,
      section: 'MCQ' as const,
      questionNumberLabel: '7',
      printedVersionNo: 1,
      isAllBoards: false,
      syllabusVariantNameBn: null,
      citation: null,
    },
  ],
  family: null,
  rights: { status: 'ORIGINAL', sourceType: 'TEAM_ORIGINAL', sourceNote: 'নমুনা — যাচাই করা হয়নি' },
  status: 'DRAFT' as const,
};
const expl = (n: string) => ({
  conceptHtml: html(`[নমুনা] ধারণা ${n}`),
  reasoningHtml: html('[নমুনা] যুক্তি $\\frac{a}{b}$'),
  misconceptionHtml: null,
  origin: 'HUMAN' as const,
});
const opt = (position: number, src: string, isCorrect = false, note: string | null = null) => ({
  position,
  html: html(src),
  isCorrect,
  noteHtml: note ? html(note) : null,
});

export const MOCK_MCQ: QuestionPreviewDTO = {
  ...base,
  publicCode: 'Q7K2M9P',
  type: 'MCQ',
  triage: 'GREEN',
  stemHtml: html('[নমুনা] সংশোধিত প্রশ্ন: $\\vec{F} = m\\vec{a}$'),
  options: [
    opt(1, '[নমুনা] বিকল্প ১', false, '[নমুনা] কেন ভুল'),
    opt(2, '[নমুনা] বিকল্প ২ $\\vec{F}$', true),
    opt(3, '[নমুনা] বিকল্প ৩', false, '[নমুনা] কেন ভুল'),
    opt(4, '[নমুনা] বিকল্প ৪'),
  ],
  explanation: expl('১'),
  versions: [
    {
      versionNo: 2,
      changeKind: 'TYPO',
      changeNote: 'নমুনা সংশোধন',
      createdAt: '2026-12-21T08:00:00.000Z',
      triage: 'GREEN',
      isCurrent: true,
    },
    {
      versionNo: 1,
      changeKind: 'INITIAL',
      changeNote: null,
      createdAt: '2026-12-20T08:00:00.000Z',
      triage: 'NOT_RUN',
      isCurrent: false,
    },
  ],
  versionNo: 2,
  currentVersionNo: 2,
  printedVersionNos: [1],
};

/** The same question viewed as printed (`?v=1`). */
const MOCK_PRINTED: QuestionPreviewDTO = {
  ...MOCK_MCQ,
  versionNo: 1,
  stemHtml: html('[নমুনা] ছাপা প্রশ্ন: $\\vec{F} = m\\vec{a}$'),
};

export const MOCK_MULTIPLE_COMPLETION: QuestionPreviewDTO = {
  ...base,
  publicCode: 'Q4DM8CE',
  type: 'MCQ',
  mcqFormat: 'MULTIPLE_COMPLETION',
  stemHtml: html(
    '[নমুনা] নিচের তথ্যগুলো লক্ষ করো—\ni. প্রথম নমুনা বিবৃতি\nii. দ্বিতীয় নমুনা বিবৃতি\niii. তৃতীয় নমুনা বিবৃতি\nনিচের কোনটি সঠিক?',
    'MULTIPLE_COMPLETION',
  ),
  options: [opt(1, 'i ও ii'), opt(2, 'i ও iii'), opt(3, 'ii ও iii', true), opt(4, 'i, ii ও iii')],
  explanation: expl('২'),
};

export const MOCK_PASSAGE: QuestionPreviewDTO = {
  ...base,
  publicCode: 'Q6P2S9A',
  type: 'MCQ',
  stemHtml: html('[নমুনা] উদ্দীপক অনুযায়ী দ্বিতীয় প্রশ্ন।'),
  options: [
    opt(1, '[নমুনা] প্রথম'),
    opt(2, '[নমুনা] দ্বিতীয়', true),
    opt(3, '[নমুনা] তৃতীয়'),
    opt(4, '[নমুনা] চতুর্থ'),
  ],
  explanation: expl('৩'),
  stimulus: {
    titleBn: '[নমুনা] উদ্দীপক',
    bodyHtml: html('[নমুনা] অনুচ্ছেদ: $\\ce{H2O}$।\n\n![উদ্দীপকের চিত্র (নমুনা)](asset:fig)'),
    order: 2,
    members: [
      { publicCode: 'Q6P2S98', order: 1 },
      { publicCode: 'Q6P2S9A', order: 2 },
      { publicCode: 'Q6P2S9B', order: 3 },
    ],
  },
};

/** ADM-08 mock data: CQ with all four sub-questions, the mhchem equation and a transparent WebP diagram. */
export const MOCK_CQ: QuestionPreviewDTO = {
  ...base,
  publicCode: 'Q5C1Q4X',
  type: 'CQ',
  defaultMarks: 10,
  stemHtml: html(
    '[নমুনা] উদ্দীপক: $\\ce{N2 + 3H2 <=> 2NH3}$\n\n![স্বচ্ছ ডায়াগ্রাম (নমুনা)](asset:alpha)',
  ),
  subQuestions: (['KA', 'KHA', 'GA', 'GHA'] as const).map((label, i) => ({
    label,
    promptHtml: html(`[নমুনা] উপপ্রশ্ন ${i + 1}`),
    marks: i + 1,
    cognitiveLevel:
      (['KNOWLEDGE', 'COMPREHENSION', 'APPLICATION', 'HIGHER_ABILITY'] as const)[i] ?? null,
    answerHtml: html(`[নমুনা — যাচাই করা হয়নি] উত্তর ${i + 1}`),
  })),
  appearances: [
    {
      bodyNameBn: 'সকল বোর্ড',
      examKind: 'HSC_BOARD',
      year: 2024,
      section: 'COMBINED',
      questionNumberLabel: '3',
      printedVersionNo: 1,
      isAllBoards: true,
      syllabusVariantNameBn: 'সংক্ষিপ্ত সিলেবাস',
      citation: null,
    },
  ],
  mappings: [],
};

export const MOCK_TABLE_SVG: QuestionPreviewDTO = {
  ...base,
  publicCode: 'Q8T3B2K',
  type: 'MCQ',
  stemHtml: html(
    '[নমুনা] সারণি ও চিত্র:\n\n| ক্রম | মান | একক |\n| --- | --- | --- |\n| ১ | ১০ | m |\n\n$$\\int_{0}^{1} x^{2}\\,dx = \\frac{1}{3}$$\n\n![এসভিজি ডায়াগ্রাম (নমুনা)](asset:svg)',
  ),
  options: Array.from({ length: 6 }, (_, i) => opt(i + 1, `[নমুনা] বিকল্প ${i + 1}`, i === 5)),
  explanation: expl('৪'),
};

export const MOCK_PREVIEWS: Record<string, QuestionPreviewDTO> = {
  mcq: MOCK_MCQ,
  printed: MOCK_PRINTED,
  'multiple-completion': MOCK_MULTIPLE_COMPLETION,
  passage: MOCK_PASSAGE,
  cq: MOCK_CQ,
  'table-svg': MOCK_TABLE_SVG,
};

const item = (
  q: QuestionPreviewDTO,
  stem: string,
  chapter: string | null,
): QuestionListItemDTO => ({
  publicCode: q.publicCode,
  type: q.type,
  status: q.status,
  isSample: q.isSample,
  examOnly: q.examOnly,
  stemExcerpt: stem,
  language: 'BN',
  triage: q.triage,
  versionNo: q.versionNo,
  mappingCount: chapter ? 1 : 0,
  chapterLabel: chapter,
});

export const MOCK_LIST: QuestionListItemDTO[] = [
  item(MOCK_MCQ, '[নমুনা] সংশোধিত প্রশ্ন: …', 'পদার্থবিজ্ঞান · প্রথম পত্র · ভেক্টর'),
  {
    ...item(MOCK_CQ, '[নমুনা] উদ্দীপক: … …', null),
    publicCode: 'Q3RT8WX',
    status: 'DRAFT',
    triage: 'NOT_RUN',
  },
  item(
    MOCK_MULTIPLE_COMPLETION,
    '[নমুনা] নিচের তথ্যগুলো লক্ষ করো— i. প্রথম নমুনা বিবৃতি ii. …',
    'পদার্থবিজ্ঞান · প্রথম পত্র · ভেক্টর',
  ),
  item(MOCK_PASSAGE, '[নমুনা] উদ্দীপক অনুযায়ী দ্বিতীয় প্রশ্ন।', 'রসায়ন · দ্বিতীয় পত্র · রাসায়নিক সাম্য'),
  { ...item(MOCK_TABLE_SVG, '[নমুনা] সারণি ও চিত্র: … …', null), triage: 'YELLOW' },
  {
    ...item(MOCK_MCQ, 'Which option is the placeholder answer?', 'পদার্থবিজ্ঞান · প্রথম পত্র · গতি'),
    publicCode: 'Q9E4N2L',
    language: 'EN',
    triage: 'RED',
  },
];

export const MOCK_FILTER_OPTIONS: FilterOptionsDTO = {
  subjects: [
    { code: 'PHY', nameBn: 'পদার্থবিজ্ঞান' },
    { code: 'CHEM', nameBn: 'রসায়ন' },
  ],
  papers: [
    {
      id: '0190a000-0000-7000-8000-000000000101',
      subjectCode: 'PHY',
      nameBn: 'পদার্থবিজ্ঞান · প্রথম পত্র',
    },
    {
      id: '0190a000-0000-7000-8000-000000000102',
      subjectCode: 'CHEM',
      nameBn: 'রসায়ন · দ্বিতীয় পত্র',
    },
  ],
  chapters: [
    {
      id: '0190a000-0000-7000-8000-000000000201',
      paperId: '0190a000-0000-7000-8000-000000000101',
      nameBn: 'ভেক্টর',
    },
    {
      id: '0190a000-0000-7000-8000-000000000202',
      paperId: '0190a000-0000-7000-8000-000000000102',
      nameBn: 'রাসায়নিক সাম্য',
    },
  ],
  topics: [
    {
      id: '0190a000-0000-7000-8000-000000000301',
      chapterId: '0190a000-0000-7000-8000-000000000201',
      nameBn: 'ভেক্টরের যোজন',
    },
  ],
};
