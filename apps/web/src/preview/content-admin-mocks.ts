import { renderRich, type QuestionContent } from '@hsc/content-format';
import type { DashboardDTO } from '@/dto/admin/dashboard';
import type { EditorDTO, SourceOptionDTO, VersionDiffDTO } from '@/dto/admin/editor';
import type { SourceOptionsDTO } from '@/dto/admin/exam-sources';
import type { BulkActionRowDTO } from '@/lib/questions/bulk';
import type { DuplicatePairDTO } from '@/lib/questions/duplicates';
import type { ExamSourceRowDTO } from '@/lib/questions/exam-source-admin';

// Gallery mock data for P2-S9a (ADM-01, ADM-07 bulk bar, ADM-09 to ADM-13, OV-21 to OV-28). Compiled only with
// NEXT_PUBLIC_PREVIEW=1. Sample content, never real questions. Rich HTML goes through the real `renderRich`, so the
// editor preview shows what the importer would store.

const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}`;

// ───────── ADM-01 dashboard ─────────

export const MOCK_DASHBOARD: DashboardDTO = {
  subjects: [
    {
      code: 'PHY',
      nameBn: 'পদার্থবিজ্ঞান',
      published: 412,
      draft: 38,
      papers: [
        { id: id(101), nameBn: 'প্রথম পত্র', published: 230, draft: 21 },
        { id: id(102), nameBn: 'দ্বিতীয় পত্র', published: 182, draft: 17 },
      ],
    },
    {
      code: 'CHEM',
      nameBn: 'রসায়ন',
      published: 305,
      draft: 52,
      papers: [
        { id: id(103), nameBn: 'প্রথম পত্র', published: 140, draft: 30 },
        { id: id(104), nameBn: 'দ্বিতীয় পত্র', published: 165, draft: 22 },
      ],
    },
  ],
  totals: {
    published: 717,
    draft: 90,
    needsChapter: 14,
    withoutExplanation: 63,
    openReports: 5,
    pendingPayments: 3,
    importsInProgress: 1,
    openDuplicates: 7,
  },
  coverage: {
    years: [2024, 2023, 2022],
    bodies: [
      { code: 'DHAKA', nameBn: 'ঢাকা বোর্ড' },
      { code: 'RAJSHAHI', nameBn: 'রাজশাহী বোর্ড' },
      { code: 'ALL_BOARDS', nameBn: 'সব বোর্ড' },
    ],
    cells: [
      { bodyCode: 'DHAKA', year: 2024, complete: 4, total: 4 },
      { bodyCode: 'DHAKA', year: 2023, complete: 2, total: 4 },
      { bodyCode: 'RAJSHAHI', year: 2024, complete: 1, total: 4 },
      { bodyCode: 'ALL_BOARDS', year: 2022, complete: 4, total: 4 },
    ],
  },
  activity: [
    { name: 'রুমান আহমেদ', count: 42 },
    { name: 'সুমাইয়া ইসলাম', count: 17 },
  ],
};

/** What a Content Editor sees: no money or imports tiles, no member activity. */
export const MOCK_DASHBOARD_EDITOR: DashboardDTO = {
  ...MOCK_DASHBOARD,
  totals: {
    ...MOCK_DASHBOARD.totals,
    openReports: 5,
    pendingPayments: null,
    importsInProgress: null,
  },
  activity: null,
};

// ───────── ADM-09 editor ─────────

const html = (src: string) =>
  renderRich(src, { mcqFormat: undefined, resolveAsset: () => null }).html;

export const MOCK_EDITOR_MCQ_CONTENT: QuestionContent = {
  type: 'MCQ',
  language: 'BN',
  stem: '[নমুনা] দুটি ভেক্টরের লব্ধি সর্বাধিক হয় যখন তাদের মধ্যবর্তী কোণ $\\theta$ হলো—',
  mcqFormat: 'STANDARD',
  difficulty: 'MEDIUM',
  options: [
    { text: '$0^\\circ$' },
    { text: '$90^\\circ$' },
    { text: '$180^\\circ$' },
    { text: '$270^\\circ$' },
  ],
  correctOption: 1,
  explanation: {
    concept: 'লব্ধির মান $R = \\sqrt{A^2 + B^2 + 2AB\\cos\\theta}$',
    reasoning: '$\\cos\\theta = 1$ হলে লব্ধি সর্বাধিক।',
    tier: 1,
    origin: 'HUMAN',
  },
};

export const MOCK_EDITOR_CQ_CONTENT: QuestionContent = {
  type: 'CQ',
  language: 'BN',
  stem: '[নমুনা] একটি বস্তু ভূমি থেকে $20\\ \\mathrm{m/s}$ বেগে ওপরে নিক্ষেপ করা হলো।',
  difficulty: 'MEDIUM',
  subQuestions: [
    {
      label: 'KA',
      prompt: 'বেগ কাকে বলে?',
      marks: 1,
      cognitiveLevel: 'KNOWLEDGE',
      answer: { text: 'সরণের হার।', origin: 'HUMAN' },
    },
    {
      label: 'KHA',
      prompt: 'ত্বরণ ব্যাখ্যা করো।',
      marks: 2,
      cognitiveLevel: 'COMPREHENSION',
      answer: { text: 'বেগের পরিবর্তনের হার।', origin: 'HUMAN' },
    },
    {
      label: 'GA',
      prompt: 'সর্বোচ্চ উচ্চতা নির্ণয় করো।',
      marks: 3,
      cognitiveLevel: 'APPLICATION',
      answer: { text: '$h = v^2/2g$', origin: 'HUMAN' },
    },
    {
      label: 'GHA',
      prompt: 'মোট উড্ডয়ন কাল বিশ্লেষণ করো।',
      marks: 4,
      cognitiveLevel: 'HIGHER_ABILITY',
      answer: null,
    },
  ],
};

/** The server-rendered preview HTML the real editor would receive for the MCQ above. */
export const MOCK_EDITOR_PREVIEW_HTML: Record<string, string> = {
  stem: html(MOCK_EDITOR_MCQ_CONTENT.stem),
  'options[0].text': html('$0^\\circ$'),
  'options[1].text': html('$90^\\circ$'),
  'options[2].text': html('$180^\\circ$'),
  'options[3].text': html('$270^\\circ$'),
  'explanation.concept': html('লব্ধির মান $R = \\sqrt{A^2 + B^2 + 2AB\\cos\\theta}$'),
  'explanation.reasoning': html('$\\cos\\theta = 1$ হলে লব্ধি সর্বাধিক।'),
};

const VERSIONS: EditorDTO['versions'] = [
  {
    versionNo: 3,
    changeKind: 'EXPLANATION',
    changeNote: 'ব্যাখ্যা যোগ করা হলো',
    createdAt: '2026-12-20T09:10:00.000Z',
    authorName: 'রুমান আহমেদ',
    isCurrent: true,
  },
  {
    versionNo: 2,
    changeKind: 'TYPO',
    changeNote: 'বানান ঠিক করা',
    createdAt: '2026-12-12T07:30:00.000Z',
    authorName: 'সুমাইয়া ইসলাম',
    isCurrent: false,
  },
  {
    versionNo: 1,
    changeKind: 'INITIAL',
    changeNote: null,
    createdAt: '2026-12-01T05:00:00.000Z',
    authorName: 'রুমান আহমেদ',
    isCurrent: false,
  },
];

const EDITOR_COMMON = {
  isSample: true,
  rights: { status: 'ORIGINAL', sourceType: 'TEAM_ORIGINAL', sourceNote: null },
  versions: VERSIONS,
  mappings: [
    {
      id: id(401),
      chapterId: id(201),
      topicId: null,
      label: 'পদার্থবিজ্ঞান · প্রথম পত্র · ভেক্টর',
      isPrimary: true,
    },
  ],
  appearances: [
    {
      id: id(501),
      examSourceId: id(601),
      sourceLabel: 'ঢাকা বোর্ড · ২০২৪ · MCQ',
      questionNumberLabel: '৭',
      sortKey: 7,
      printedVersionNo: 2,
      citation: null,
    },
  ],
  family: {
    familyId: id(701),
    familyKey: 'F-8KQ2',
    variantType: 'NUMBERS_CHANGED',
    representativeCode: 'Q7KM2PD',
    members: [
      { publicCode: 'Q7KM2PD', isThis: true },
      { publicCode: 'Q9TX4WB', isThis: false },
    ],
  },
  reports: [
    {
      id: id(801),
      category: 'WRONG_ANSWER',
      status: 'OPEN',
      comment: 'উত্তর ভুল মনে হচ্ছে',
      createdAt: '2026-12-22T10:00:00.000Z',
      versionNo: 3,
    },
  ],
  audit: [
    {
      action: 'question.version.create',
      actorName: 'রুমান আহমেদ',
      createdAt: '2026-12-20T09:10:00.000Z',
    },
    { action: 'question.publish', actorName: 'রুমান আহমেদ', createdAt: '2026-12-20T09:12:00.000Z' },
  ],
  stimulus: null,
} as const;

export const MOCK_EDITOR_MCQ: EditorDTO = {
  publicCode: 'Q7KM2PD',
  type: 'MCQ',
  status: 'PUBLISHED',
  examOnly: false,
  currentVersionNo: 3,
  latestVersionNo: 3,
  content: MOCK_EDITOR_MCQ_CONTENT,
  ...EDITOR_COMMON,
  mappings: [...EDITOR_COMMON.mappings],
  appearances: [...EDITOR_COMMON.appearances],
  family: { ...EDITOR_COMMON.family, members: [...EDITOR_COMMON.family.members] },
  reports: [...EDITOR_COMMON.reports],
  audit: [...EDITOR_COMMON.audit],
  versions: [...VERSIONS],
};

export const MOCK_EDITOR_CQ: EditorDTO = {
  ...MOCK_EDITOR_MCQ,
  publicCode: 'Q3RT8WX',
  type: 'CQ',
  status: 'DRAFT',
  content: MOCK_EDITOR_CQ_CONTENT,
  family: null,
  appearances: [],
  reports: null,
  currentVersionNo: 1,
  latestVersionNo: 1,
  versions: [{ ...VERSIONS[2]!, isCurrent: true }],
};

export const MOCK_APPEARANCE_SOURCES: SourceOptionDTO[] = [
  { id: id(601), label: 'ঢাকা বোর্ড · ২০২৪ · পদার্থবিজ্ঞান প্রথম পত্র · MCQ' },
  { id: id(602), label: 'রাজশাহী বোর্ড · ২০২৩ · পদার্থবিজ্ঞান প্রথম পত্র · MCQ' },
];

export const MOCK_DIFF: VersionDiffDTO = {
  fromVersionNo: 2,
  toVersionNo: 3,
  answerKeyChanged: true,
  fields: [
    {
      label: 'stem',
      same: false,
      a: [
        { text: 'দুটি ভেক্টরের লব্ধি ', changed: false },
        { text: 'ন্যূনতম', changed: true },
        { text: ' হয় যখন—', changed: false },
      ],
      b: [
        { text: 'দুটি ভেক্টরের লব্ধি ', changed: false },
        { text: 'সর্বাধিক', changed: true },
        { text: ' হয় যখন—', changed: false },
      ],
    },
    {
      label: 'option:1',
      same: false,
      a: [{ text: '$180^\\circ$', changed: true }],
      b: [{ text: '$0^\\circ$', changed: true }],
    },
    {
      label: 'option:2',
      same: true,
      a: [{ text: '$90^\\circ$', changed: false }],
      b: [{ text: '$90^\\circ$', changed: false }],
    },
  ],
};

// ───────── ADM-11 exam sources ─────────

export const MOCK_SOURCE_OPTIONS: SourceOptionsDTO = {
  bodies: [
    { id: id(901), code: 'DHAKA', nameBn: 'ঢাকা বোর্ড', isBoard: true },
    { id: id(902), code: 'RAJSHAHI', nameBn: 'রাজশাহী বোর্ড', isBoard: true },
    { id: id(903), code: 'CUMILLA', nameBn: 'কুমিল্লা বোর্ড', isBoard: true },
    { id: id(904), code: 'ALL_BOARDS', nameBn: 'সব বোর্ড', isBoard: false },
  ],
  subjects: [
    { id: id(951), nameBn: 'পদার্থবিজ্ঞান' },
    { id: id(952), nameBn: 'রসায়ন' },
  ],
  papers: [
    { id: id(101), subjectId: id(951), subjectNameBn: 'পদার্থবিজ্ঞান', nameBn: 'প্রথম পত্র' },
    { id: id(102), subjectId: id(951), subjectNameBn: 'পদার্থবিজ্ঞান', nameBn: 'দ্বিতীয় পত্র' },
    { id: id(103), subjectId: id(952), subjectNameBn: 'রসায়ন', nameBn: 'প্রথম পত্র' },
  ],
};

const src = (
  n: number,
  body: string,
  code: string,
  year: number,
  paper: string,
  section: ExamSourceRowDTO['section'],
  expected: number | null,
  count: number,
  status: ExamSourceRowDTO['status'] = 'ACTIVE',
): ExamSourceRowDTO => ({
  id: id(1000 + n),
  bodyNameBn: body,
  bodyCode: code,
  examYear: year,
  examKind: 'HSC_BOARD',
  subjectNameBn: 'পদার্থবিজ্ঞান',
  paperNameBn: paper,
  section,
  setCode: null,
  unitCode: null,
  sessionLabel: null,
  examDate: null,
  citation: null,
  expectedQuestionCount: expected,
  appearanceCount: count,
  complete: expected != null ? count >= expected : count > 0,
  status,
});

export const MOCK_SOURCE_ROWS: ExamSourceRowDTO[] = [
  src(1, 'ঢাকা বোর্ড', 'DHAKA', 2024, 'প্রথম পত্র', 'MCQ', 30, 30),
  src(2, 'ঢাকা বোর্ড', 'DHAKA', 2024, 'প্রথম পত্র', 'CQ', 7, 5),
  src(3, 'রাজশাহী বোর্ড', 'RAJSHAHI', 2023, 'দ্বিতীয় পত্র', 'MCQ', null, 0),
  src(4, 'সব বোর্ড', 'ALL_BOARDS', 2022, 'প্রথম পত্র', 'COMBINED', 37, 37, 'ARCHIVED'),
];

export const MOCK_WIZARD_PLAN = {
  ok: true as const,
  toCreate: 5,
  existing: 1,
  rows: [
    {
      examBodyId: id(901),
      bodyNameBn: 'ঢাকা বোর্ড',
      paperId: id(101),
      paperNameBn: 'প্রথম পত্র',
      subjectId: id(951),
      section: 'MCQ' as const,
      expectedQuestionCount: 30,
      exists: true,
    },
    {
      examBodyId: id(901),
      bodyNameBn: 'ঢাকা বোর্ড',
      paperId: id(101),
      paperNameBn: 'প্রথম পত্র',
      subjectId: id(951),
      section: 'CQ' as const,
      expectedQuestionCount: 7,
      exists: false,
    },
  ],
};

// ───────── ADM-12 duplicates ─────────

const seg = (text: string, changed = false) => ({ text, changed });
export const MOCK_PAIRS: DuplicatePairDTO[] = [
  {
    id: id(1101),
    similarity: 0.93,
    source: 'SCAN',
    mergeBlocked: 'none',
    a: {
      side: 'A',
      publicCode: 'Q7KM2PD',
      type: 'MCQ',
      status: 'PUBLISHED',
      language: 'BN',
      examOnly: false,
      versionNo: 3,
      fields: [
        {
          label: 'stem',
          segs: [
            seg('দুটি ভেক্টরের লব্ধি '),
            seg('সর্বাধিক', true),
            seg(' হয় যখন তাদের মধ্যবর্তী কোণ কত?'),
          ],
        },
        { label: 'sub:KA', segs: [seg('$0^\\circ$')] },
      ],
      chapters: ['পদার্থবিজ্ঞান · প্রথম পত্র · ভেক্টর'],
      appearances: ['ঢাকা বোর্ড ২০২৪ · ৭'],
      familyKey: null,
      examRefs: 2,
      inStimulus: false,
    },
    b: {
      side: 'B',
      publicCode: 'Q9TX4WB',
      type: 'MCQ',
      status: 'DRAFT',
      language: 'BN',
      examOnly: false,
      versionNo: 1,
      fields: [
        {
          label: 'stem',
          segs: [
            seg('দুটি ভেক্টরের লব্ধি '),
            seg('বৃহত্তম', true),
            seg(' হয় যখন তাদের মধ্যবর্তী কোণ কত?'),
          ],
        },
        { label: 'sub:KA', segs: [seg('$0^\\circ$')] },
      ],
      chapters: [],
      appearances: ['রাজশাহী বোর্ড ২০২৩ · ১২'],
      familyKey: null,
      examRefs: 0,
      inStimulus: false,
    },
  },
  {
    id: id(1102),
    similarity: 0.88,
    source: 'IMPORT',
    mergeBlocked: 'exam_references_both',
    a: {
      side: 'A',
      publicCode: 'Q4DD8HN',
      type: 'MCQ',
      status: 'PUBLISHED',
      language: 'BN',
      examOnly: false,
      versionNo: 1,
      fields: [{ label: 'stem', segs: [seg('বল ও ভরবেগের সম্পর্ক কোনটি?')] }],
      chapters: ['পদার্থবিজ্ঞান · প্রথম পত্র · নিউটনীয় বলবিদ্যা'],
      appearances: [],
      familyKey: 'F-8KQ2',
      examRefs: 4,
      inStimulus: false,
    },
    b: {
      side: 'B',
      publicCode: 'Q6VC3JR',
      type: 'MCQ',
      status: 'PUBLISHED',
      language: 'BN',
      examOnly: false,
      versionNo: 2,
      fields: [
        { label: 'stem', segs: [seg('বল ও ভরবেগের সম্পর্ক '), seg('কোনটি সঠিক', true), seg('?')] },
      ],
      chapters: ['পদার্থবিজ্ঞান · প্রথম পত্র · নিউটনীয় বলবিদ্যা'],
      appearances: [],
      familyKey: null,
      examRefs: 1,
      inStimulus: false,
    },
  },
];

// ───────── ADM-13 bulk actions ─────────

const NOW = new Date('2026-12-26T09:00:00.000Z');
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const until = (h: number) => new Date(NOW.getTime() - h * 3_600_000 + 24 * 3_600_000).toISOString();
export const MOCK_BULK_NOW = NOW.toISOString();
export const MOCK_BULK_ROWS: BulkActionRowDTO[] = [
  {
    id: id(1201),
    kind: 'PUBLISH',
    count: 24,
    skippedCount: 2,
    actorName: 'রুমান আহমেদ',
    mine: true,
    createdAt: ago(1),
    undoUntil: until(1),
    undone: false,
    canUndo: true,
    chapterLabel: null,
  },
  {
    id: id(1202),
    kind: 'MAP_CHAPTER',
    count: 9,
    skippedCount: 0,
    actorName: 'সুমাইয়া ইসলাম',
    mine: false,
    createdAt: ago(6),
    undoUntil: until(6),
    undone: false,
    canUndo: true,
    chapterLabel: 'ভেক্টর',
  },
  {
    id: id(1203),
    kind: 'ARCHIVE',
    count: 3,
    skippedCount: 0,
    actorName: 'রুমান আহমেদ',
    mine: true,
    createdAt: ago(20),
    undoUntil: until(20),
    undone: true,
    canUndo: false,
    chapterLabel: null,
  },
  {
    id: id(1204),
    kind: 'SET_RIGHTS',
    count: 40,
    skippedCount: 5,
    actorName: 'সুমাইয়া ইসলাম',
    mine: false,
    createdAt: ago(23.5),
    undoUntil: until(23.5),
    undone: false,
    canUndo: false,
    chapterLabel: null,
  },
];
