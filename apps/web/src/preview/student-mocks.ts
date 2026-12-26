import type { QuestionPreviewDTO } from '@/dto/admin/questions';
import {
  boardChooserSchema,
  boardPaperPageSchema,
  boardPapersSchema,
  boardSubjectsSchema,
  boardYearsSchema,
  hscChapterListSchema,
  hscChapterPageSchema,
  hscPaperListSchema,
  hscSubjectListSchema,
  questionPageSchema,
  type BoardChooserDTO,
  type BoardPaperPageDTO,
  type BoardPapersDTO,
  type BoardSubjectsDTO,
  type BoardYearsDTO,
  type HscChapterListDTO,
  type HscChapterPageDTO,
  type HscPaperListDTO,
  type HscSubjectListDTO,
  type QuestionPageDTO,
} from '@/dto/public/questions';
import { searchFacetsSchema, type SearchFacetsDTO, type SearchItemDTO } from '@/dto/public/search';
import type { RevealDTO } from '@/dto/student/reveal';
import { practiceCheckSchema, type PracticeCheckDTO } from '@/dto/student/practice-check';
import { practiceHubSchema, type PracticeHubDTO } from '@/dto/student/practice-hub';
import {
  practiceSessionSchema,
  type PracticeSessionDTO,
  type PracticeSource,
} from '@/dto/student/practice-session';
import type { VariationDTO } from '@/dto/public/questions';
import type { HomeBoard } from '@/components/student/home-screen';
import type { RecentPaper } from '@/lib/recent-papers';
import { MOCK_CQ, MOCK_MCQ, MOCK_MULTIPLE_COMPLETION, MOCK_PASSAGE } from './question-mocks';
import {
  bookmarkListSchema,
  homeStripsSchema,
  mistakeListSchema,
  type BookmarkListDTO,
  type HomeStrips,
  type MistakeListDTO,
} from '@/dto/student/personal';
import type { PersonalPreview } from '@/components/student/personal-status';

// Gallery mock data for PUB-01…PUB-07 / OV-09 / OV-10 (UI_PAGE_INVENTORY "Preview mock data"). Built from the
// ADM-08 mocks (real renderRich output) and split the way the live app splits it: the public page DTO, which has no
// answer, and the reveal response. Compiled only with NEXT_PUBLIC_PREVIEW=1.

/** PUB-02 mock: the nine boards and সকল বোর্ড. */
/** Variations tab (PRD C.4): two other members of the family, one with changed numbers. */
export const MOCK_VARIATIONS: VariationDTO[] = [
  {
    publicCode: 'Q7K2M9Q',
    type: 'MCQ',
    variantType: 'NUMBERS_CHANGED',
    excerpt: 'সরল দোলকের দৈর্ঘ্য নয়গুণ করলে পর্যায়কাল কতগুণ হবে?',
  },
  {
    publicCode: 'Q7K2M9R',
    type: 'CQ',
    variantType: 'CONCEPT_SAME',
    excerpt: 'একটি সরল দোলকের দৈর্ঘ্য ও পর্যায়কালের সম্পর্ক বিশ্লেষণ করো।',
  },
];

export const MOCK_BOARDS: HomeBoard[] = [
  ['dhaka', 'ঢাকা', 'Dhaka'],
  ['rajshahi', 'রাজশাহী', 'Rajshahi'],
  ['cumilla', 'কুমিল্লা', 'Cumilla'],
  ['jashore', 'যশোর', 'Jashore'],
  ['chattogram', 'চট্টগ্রাম', 'Chattogram'],
  ['barishal', 'বরিশাল', 'Barishal'],
  ['sylhet', 'সিলেট', 'Sylhet'],
  ['dinajpur', 'দিনাজপুর', 'Dinajpur'],
  ['mymensingh', 'ময়মনসিংহ', 'Mymensingh'],
  ['all-boards', 'সকল বোর্ড', 'All boards'],
].map(([slug, nameBn, nameEn]) => ({ slug, nameBn, nameEn }) as HomeBoard);

const appearance = (
  body: [string, string],
  year: number,
  n: string,
): QuestionPageDTO['appearances'][number] => ({
  bodySlug: body[0],
  bodyNameBn: body[1],
  isAllBoards: false,
  year,
  subjectSlug: 'physics',
  subjectNameBn: 'পদার্থবিজ্ঞান',
  paperSlug: 'p1',
  paperNameBn: 'প্রথম পত্র',
  section: 'MCQ',
  questionNumberLabel: n,
  marks: null,
});

/** PUB-07 mock: appeared in ঢাকা ২০২৫ প্রশ্ন ৭ and যশোর ২০২৩ প্রশ্ন ১১. */
const APPEARANCES = [
  appearance(['dhaka', 'ঢাকা'], 2025, '7'),
  appearance(['jashore', 'যশোর'], 2023, '11'),
];

function toPage(q: QuestionPreviewDTO, appearances = APPEARANCES): QuestionPageDTO {
  return questionPageSchema.parse({
    question: {
      publicCode: q.publicCode,
      type: q.type,
      language: q.language,
      versionNo: q.versionNo,
      stemHtml: q.stemHtml,
      mcqFormat: q.mcqFormat,
      difficulty: null,
      marks: q.defaultMarks,
      stimulus: q.stimulus
        ? {
            id: '01940000-0000-7000-8000-000000000001',
            titleBn: q.stimulus.titleBn,
            bodyHtml: q.stimulus.bodyHtml,
          }
        : null,
      stimulusOrder: q.stimulus?.order ?? null,
      options: q.options.map((o) => ({ position: o.position, bodyHtml: o.html })),
      subQuestions: q.subQuestions.map((s, i) => ({
        label: s.label,
        position: i + 1,
        promptHtml: s.promptHtml,
        marks: s.marks,
      })),
    },
    appearances,
    stimulusSiblings: (q.stimulus?.members ?? [])
      .filter((m) => m.publicCode !== q.publicCode)
      .map((m) => ({ publicCode: m.publicCode, stimulusOrder: m.order })),
    variations: q.type === 'MCQ' ? MOCK_VARIATIONS : [],
    chapter: {
      subjectSlug: 'physics',
      subjectNameBn: 'পদার্থবিজ্ঞান',
      paperSlug: 'p1',
      paperNameBn: 'প্রথম পত্র',
      chapterSlug: 'vector',
      chapterNameBn: 'ভেক্টর',
    },
  });
}

function toReveal(q: QuestionPreviewDTO, aiAssisted: boolean): RevealDTO {
  if (q.type === 'CQ')
    return {
      type: 'CQ',
      publicCode: q.publicCode,
      versionNo: q.versionNo,
      answers: q.subQuestions.flatMap((s, i) =>
        s.answerHtml ? [{ label: s.label, position: i + 1, answerHtml: s.answerHtml }] : [],
      ),
      aiAssisted,
    };
  return {
    type: 'MCQ',
    publicCode: q.publicCode,
    versionNo: q.versionNo,
    correctPosition: q.options.find((o) => o.isCorrect)?.position ?? 1,
    explanation: q.explanation
      ? {
          tier: 1,
          conceptHtml: q.explanation.conceptHtml,
          reasoningHtml: q.explanation.reasoningHtml,
          misconceptionHtml: q.explanation.misconceptionHtml,
        }
      : null,
    optionNotes: q.options.flatMap((o) =>
      o.noteHtml ? [{ position: o.position, noteHtml: o.noteHtml }] : [],
    ),
    aiAssisted,
  };
}

export const PAGE_MCQ = toPage(MOCK_MCQ);
export const PAGE_MULTIPLE_COMPLETION = toPage(MOCK_MULTIPLE_COMPLETION);
export const PAGE_PASSAGE = toPage(MOCK_PASSAGE);
export const PAGE_CQ = toPage(MOCK_CQ, [
  { ...appearance(['all-boards', 'সকল বোর্ড'], 2024, '3'), isAllBoards: true, section: 'COMBINED' },
]);
export const REVEAL_MCQ = toReveal(MOCK_MCQ, true);
export const REVEAL_CQ = toReveal(MOCK_CQ, false);

// ───────── Board Questions flow PUB-02…PUB-06 (P2-S1c) ─────────

const DHAKA = { slug: 'dhaka', nameBn: 'ঢাকা', nameEn: 'Dhaka', isAllBoards: false };

/** PUB-02: nine boards + সকল বোর্ড. */
export const MOCK_BOARD_CHOOSER: BoardChooserDTO = boardChooserSchema.parse({
  items: MOCK_BOARDS.map((b) => ({ ...b, isAllBoards: b.slug === 'all-boards' })),
});

/** PUB-03 mock: ঢাকা ২০২৫ (৯টি পেপার), ২০২৪ (৯টি), ২০২৩ (৮টি). */
export const MOCK_BOARD_YEARS: BoardYearsDTO = boardYearsSchema.parse({
  body: DHAKA,
  items: [
    { year: 2025, paperCount: 9 },
    { year: 2024, paperCount: 9 },
    { year: 2023, paperCount: 8 },
  ],
});

/** PUB-04 mock: ঢাকা ২০২৫, five subjects. */
export const MOCK_BOARD_SUBJECTS: BoardSubjectsDTO = boardSubjectsSchema.parse({
  body: DHAKA,
  year: 2025,
  items: [
    ['physics', 'পদার্থবিজ্ঞান', 'Physics', 2],
    ['chemistry', 'রসায়ন', 'Chemistry', 2],
    ['higher-math', 'উচ্চতর গণিত', 'Higher Mathematics', 2],
    ['biology', 'জীববিজ্ঞান', 'Biology', 1],
    ['ict', 'তথ্য ও যোগাযোগ প্রযুক্তি', 'ICT', 1],
  ].map(([slug, nameBn, nameEn, paperCount]) => ({ slug, nameBn, nameEn, paperCount })),
});

/** PUB-05 mock: পদার্থবিজ্ঞান ১ম পত্র · MCQ ২৫ · CQ ৮; ২য় পত্র not added yet. */
export const MOCK_BOARD_PAPERS: BoardPapersDTO = boardPapersSchema.parse({
  body: DHAKA,
  year: 2025,
  subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
  items: [
    {
      slug: '1st-paper',
      nameBn: '১ম পত্র',
      isSingle: false,
      sections: [
        { section: 'MCQ', count: 25 },
        { section: 'CQ', count: 8 },
      ],
    },
    { slug: '2nd-paper', nameBn: '২য় পত্র', isSingle: false, sections: [] },
  ],
});

/** PUB-05 for a one-paper subject: the row is the subject's name, never "একক পত্র". */
export const MOCK_BOARD_PAPERS_SINGLE: BoardPapersDTO = boardPapersSchema.parse({
  body: { slug: 'jashore', nameBn: 'যশোর', nameEn: 'Jashore', isAllBoards: false },
  year: 2019,
  subject: { slug: 'ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' },
  items: [
    { slug: 'single', nameBn: 'একক পত্র', isSingle: true, sections: [{ section: 'MCQ', count: 1 }] },
  ],
});

const paperAppearance = (n: string, body: [string, string] = ['dhaka', 'ঢাকা'], year = 2025) => ({
  ...appearance(body, year, n),
  paperSlug: '1st-paper',
  paperNameBn: '১ম পত্র',
});

/** A passage member with its own code and printed number (the mock passage has one published member). */
const passageMember = (code: string, order: number) => ({
  ...PAGE_PASSAGE.question,
  publicCode: code,
  stimulusOrder: order,
});

/**
 * PUB-06 mock: ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র · MCQ, "২৫টির মধ্যে ২৩টি প্রশ্ন আছে": Q1 (appeared twice),
 * a বহুপদী question, and a passage block প্রশ্ন ১২–১৪; more to load.
 */
export const MOCK_PAPER_PAGE: BoardPaperPageDTO = boardPaperPageSchema.parse({
  body: DHAKA,
  year: 2025,
  subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
  paper: { slug: '1st-paper', nameBn: '১ম পত্র', isSingle: false },
  section: 'MCQ',
  sections: [
    { section: 'MCQ', count: 23 },
    { section: 'CQ', count: 8 },
  ],
  availableCount: 23,
  expectedCount: 25,
  items: [
    {
      questionNumberLabel: '1',
      sortKey: 1,
      marks: null,
      question: PAGE_MCQ.question,
      appearances: [paperAppearance('1'), paperAppearance('11', ['jashore', 'যশোর'], 2023)],
    },
    {
      questionNumberLabel: '2',
      sortKey: 2,
      marks: null,
      question: PAGE_MULTIPLE_COMPLETION.question,
      appearances: [paperAppearance('2')],
    },
    ...[12, 13, 14].map((n, i) => ({
      questionNumberLabel: String(n),
      sortKey: n,
      marks: null,
      question: passageMember(`Q7PSG${String.fromCharCode(65 + i)}0`, i + 1),
      appearances: [paperAppearance(String(n))],
    })),
  ],
  nextCursor: '14:01940000-0000-7000-8000-000000000014',
});

/** PUB-06 CQ section of the same paper. */
export const MOCK_PAPER_CQ: BoardPaperPageDTO = boardPaperPageSchema.parse({
  ...MOCK_PAPER_PAGE,
  section: 'CQ',
  availableCount: 8,
  expectedCount: 8,
  items: [
    {
      questionNumberLabel: '3',
      sortKey: 3,
      marks: 10,
      question: PAGE_CQ.question,
      appearances: [{ ...paperAppearance('3'), section: 'CQ' }],
    },
  ],
  nextCursor: null,
});

/** PUB-06 for a one-paper subject (ICT): headings and crumbs say "তথ্য ও যোগাযোগ প্রযুক্তি", never "একক পত্র". */
export const MOCK_PAPER_SINGLE: BoardPaperPageDTO = boardPaperPageSchema.parse({
  ...MOCK_PAPER_PAGE,
  body: MOCK_BOARD_PAPERS_SINGLE.body,
  year: 2019,
  subject: MOCK_BOARD_PAPERS_SINGLE.subject,
  paper: { slug: 'single', nameBn: 'একক পত্র', isSingle: true },
  sections: [{ section: 'MCQ', count: 1 }],
  availableCount: 1,
  expectedCount: null,
  items: [
    {
      ...(MOCK_PAPER_PAGE.items[0] as BoardPaperPageDTO['items'][number]),
      questionNumberLabel: '46',
      sortKey: 46,
      appearances: [],
    },
  ],
  nextCursor: null,
});

/** PUB-06 empty: the CQ tab of a paper with MCQ only. */
export const MOCK_PAPER_EMPTY: BoardPaperPageDTO = boardPaperPageSchema.parse({
  ...MOCK_PAPER_PAGE,
  section: 'CQ',
  sections: [{ section: 'MCQ', count: 23 }],
  availableCount: 0,
  expectedCount: null,
  items: [],
  nextCursor: null,
});

/** K.5 recent chips: ঢাকা ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র, রাজশাহী ২০২৪ · রসায়ন ২য় পত্র, যশোর ২০১৯ · ICT. */
export const MOCK_RECENT: RecentPaper[] = [
  {
    body: 'dhaka',
    bodyNameBn: 'ঢাকা',
    year: 2025,
    subject: 'physics',
    subjectNameBn: 'পদার্থবিজ্ঞান',
    paper: '1st-paper',
    paperNameBn: '১ম পত্র',
    isSingle: false,
    section: 'MCQ',
  },
  {
    body: 'rajshahi',
    bodyNameBn: 'রাজশাহী',
    year: 2024,
    subject: 'chemistry',
    subjectNameBn: 'রসায়ন',
    paper: '2nd-paper',
    paperNameBn: '২য় পত্র',
    isSingle: false,
    section: 'MCQ',
  },
  {
    body: 'jashore',
    bodyNameBn: 'যশোর',
    year: 2019,
    subject: 'ict',
    subjectNameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি',
    paper: 'single',
    paperNameBn: 'একক পত্র',
    isSingle: true,
    section: 'MCQ',
  },
];

// ───────── HSC chapter flow (PUB-08…PUB-12) ─────────

/** PUB-08 mock: "পদার্থবিজ্ঞান · ২,৪১০টি প্রশ্ন". */
export const MOCK_HSC_SUBJECTS: HscSubjectListDTO = hscSubjectListSchema.parse({
  items: [
    { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান', nameEn: 'Physics', questionCount: 2410 },
    { slug: 'chemistry', nameBn: 'রসায়ন', nameEn: 'Chemistry', questionCount: 2215 },
    { slug: 'biology', nameBn: 'জীববিজ্ঞান', nameEn: 'Biology', questionCount: 1980 },
    {
      slug: 'higher-math',
      nameBn: 'উচ্চতর গণিত',
      nameEn: 'Higher Mathematics',
      questionCount: 1650,
    },
    { slug: 'ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', nameEn: 'ICT', questionCount: 0 },
  ],
});

/** PUB-09 mock: রসায়ন ১ম পত্র · ১,১২০টি প্রশ্ন; the 2nd paper has none yet (shown, not hidden). */
export const MOCK_HSC_PAPERS: HscPaperListDTO = hscPaperListSchema.parse({
  subject: { slug: 'chemistry', nameBn: 'রসায়ন' },
  items: [
    { slug: '1st-paper', nameBn: '১ম পত্র', nameEn: '1st paper', questionCount: 1120 },
    { slug: '2nd-paper', nameBn: '২য় পত্র', nameEn: '2nd paper', questionCount: 0 },
  ],
});

/** A one-paper subject: one row named after the subject, slug `single`. */
export const MOCK_HSC_PAPERS_SINGLE: HscPaperListDTO = hscPaperListSchema.parse({
  subject: { slug: 'ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' },
  items: [{ slug: 'single', nameBn: 'একক পত্র', nameEn: 'Single paper', questionCount: 340 }],
});

/** PUB-10 mock: "অধ্যায় ৩: গতিবিদ্যা · ৩১২টি প্রশ্ন"; one chapter without questions keeps its row. */
export const MOCK_HSC_CHAPTERS: HscChapterListDTO = hscChapterListSchema.parse({
  subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
  paper: { slug: '1st-paper', nameBn: '১ম পত্র' },
  items: [
    {
      slug: 'physical-world',
      chapterNo: 1,
      nameBn: 'ভৌত জগৎ ও পরিমাপ',
      nameEn: 'Physical world',
      questionCount: 120,
    },
    { slug: 'vector', chapterNo: 2, nameBn: 'ভেক্টর', nameEn: 'Vector', questionCount: 210 },
    { slug: 'dynamics', chapterNo: 3, nameBn: 'গতিবিদ্যা', nameEn: 'Dynamics', questionCount: 312 },
    {
      slug: 'newtonian-mechanics',
      chapterNo: 4,
      nameBn: 'নিউটনিয়ান বলবিদ্যা',
      nameEn: 'Newtonian mechanics',
      questionCount: 0,
    },
  ],
});

const HSC_TOPICS = [
  { slug: 'projectile', nameBn: 'প্রক্ষেপক গতি', nameEn: 'Projectile motion', questionCount: 48 },
  { slug: 'circular-motion', nameBn: 'বৃত্তাকার গতি', nameEn: 'Circular motion', questionCount: 31 },
];

/** PUB-11 mock: পদার্থ ১ম · অধ্যায় ৩: গতিবিদ্যা, topic chips, first stems (a passage block of three), more to load. */
export const MOCK_HSC_CHAPTER: HscChapterPageDTO = hscChapterPageSchema.parse({
  subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
  paper: { slug: '1st-paper', nameBn: '১ম পত্র' },
  chapter: { slug: 'dynamics', nameBn: 'গতিবিদ্যা', questionCount: 312 },
  topics: HSC_TOPICS,
  topic: null,
  items: [
    PAGE_MCQ.question,
    PAGE_MULTIPLE_COMPLETION.question,
    ...[0, 1, 2].map((i) => passageMember(`Q7PSG${String.fromCharCode(65 + i)}0`, i + 1)),
  ],
  nextCursor: '01940000-0000-7000-8000-000000000014',
});

/** PUB-12 mock: "টাইপ: প্রক্ষেপক গতি · ৪৮টি প্রশ্ন". */
export const MOCK_HSC_TOPIC: HscChapterPageDTO = hscChapterPageSchema.parse({
  ...MOCK_HSC_CHAPTER,
  topic: HSC_TOPICS[0],
  items: [PAGE_MCQ.question, PAGE_MULTIPLE_COMPLETION.question],
  nextCursor: '01940000-0000-7000-8000-000000000002',
});

/** PUB-11 for a guest or Free student on a chapter with a 30% preview: the stems end in the unlock card (P2-S10a). */
export const MOCK_HSC_CHAPTER_LOCKED: HscChapterPageDTO = hscChapterPageSchema.parse({
  ...MOCK_HSC_CHAPTER,
  nextCursor: null,
  locked: { remaining: 218, resumeCursor: '01940000-0000-7000-8000-000000000014' },
});

export const MOCK_HSC_CHAPTER_EMPTY: HscChapterPageDTO = hscChapterPageSchema.parse({
  ...MOCK_HSC_CHAPTER,
  chapter: { slug: 'newtonian-mechanics', nameBn: 'নিউটনিয়ান বলবিদ্যা', questionCount: 0 },
  topics: [],
  items: [],
  nextCursor: null,
});

export const MOCK_HSC_TOPIC_EMPTY: HscChapterPageDTO = hscChapterPageSchema.parse({
  ...MOCK_HSC_CHAPTER,
  topic: { ...HSC_TOPICS[1], questionCount: 0 },
  items: [],
  nextCursor: null,
});

// ───────── Practice STU-01 / STU-02 (P2-S2) ─────────

const hubChapters = (completion: (i: number) => number | null) =>
  [
    { slug: 'physical-world', chapterNo: 1, nameBn: 'ভৌত জগৎ ও পরিমাপ', questionCount: 180 },
    { slug: 'vector', chapterNo: 2, nameBn: 'ভেক্টর', questionCount: 240 },
    { slug: 'dynamics', chapterNo: 3, nameBn: 'গতিবিদ্যা', questionCount: 310 },
    { slug: 'work-energy', chapterNo: 5, nameBn: 'কাজ, শক্তি ও ক্ষমতা', questionCount: 0 },
  ].map((ch, i) => ({ ...ch, completion: completion(i) }));

function hub(signedIn: boolean): PracticeHubDTO {
  const pct = (i: number) => (signedIn ? ([62, 18, 0, 0][i] ?? 0) : null);
  return practiceHubSchema.parse({
    signedIn,
    subjects: [
      {
        slug: 'physics',
        nameBn: 'পদার্থবিজ্ঞান',
        questionCount: 730,
        completion: signedIn ? 21 : null,
        papers: [
          { slug: '1st-paper', nameBn: 'প্রথম পত্র', isSingle: false, chapters: hubChapters(pct) },
          { slug: '2nd-paper', nameBn: 'দ্বিতীয় পত্র', isSingle: false, chapters: [] },
        ],
      },
      {
        slug: 'ict',
        nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি',
        questionCount: 0,
        completion: signedIn ? 0 : null,
        papers: [{ slug: 'single', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', isSingle: true, chapters: [] }],
      },
    ],
  });
}

export const MOCK_PRACTICE_HUB_GUEST = hub(false);
export const MOCK_PRACTICE_HUB = hub(true);
export const MOCK_PRACTICE_HUB_EMPTY: PracticeHubDTO = { signedIn: true, subjects: [] };

export const MOCK_PRACTICE_SOURCE: PracticeSource = {
  source: 'chapter',
  subject: 'physics',
  paper: '1st-paper',
  chapter: 'vector',
};

const item = (p: QuestionPageDTO) => ({
  question: p.question,
  appearances: p.appearances,
  variations: p.variations,
});

export const MOCK_PRACTICE_SESSION: PracticeSessionDTO = practiceSessionSchema.parse({
  heading: {
    kind: 'chapter',
    subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
    paper: { slug: '1st-paper', nameBn: 'প্রথম পত্র' },
    chapter: { slug: 'vector', nameBn: 'ভেক্টর' },
    topic: null,
  },
  seed: 'k3x9m2qa',
  items: [item(PAGE_MCQ), item(PAGE_MULTIPLE_COMPLETION), item(PAGE_CQ)],
});

/** "চেক করো" result for PAGE_MCQ: the student picked a wrong option. */
export function practiceResult(selectedPosition: number): PracticeCheckDTO {
  const r = REVEAL_MCQ;
  if (r.type !== 'MCQ') throw new Error('REVEAL_MCQ must be an MCQ reveal');
  return practiceCheckSchema.parse({
    publicCode: r.publicCode,
    versionNo: r.versionNo,
    selectedPosition,
    correctPosition: r.correctPosition,
    isCorrect: selectedPosition === r.correctPosition,
    explanation: r.explanation,
    optionNotes: r.optionNotes,
    aiAssisted: r.aiAssisted,
  });
}

// ───────── Search PUB-13 / OV-07 / OV-08 (P2-S3) ─────────

/** OV-08 choices: the PUB-10 tree, the chapter's টাইপ list, three boards, years 2015–2025. */
export const MOCK_SEARCH_FACETS: SearchFacetsDTO = searchFacetsSchema.parse({
  subjects: [
    {
      slug: 'physics',
      nameBn: 'পদার্থবিজ্ঞান',
      papers: [
        {
          slug: '1st-paper',
          nameBn: '১ম পত্র',
          isSingle: false,
          chapters: MOCK_HSC_CHAPTERS.items.map(({ slug, nameBn, chapterNo }) => ({
            slug,
            nameBn,
            chapterNo,
          })),
        },
        { slug: '2nd-paper', nameBn: '২য় পত্র', isSingle: false, chapters: [] },
      ],
    },
    {
      slug: 'ict',
      nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি',
      papers: [{ slug: 'single', nameBn: 'একক পত্র', isSingle: true, chapters: [] }],
    },
  ],
  topics: HSC_TOPICS.map(({ slug, nameBn }) => ({ slug, nameBn })),
  boards: [
    { slug: 'dhaka', nameBn: 'ঢাকা' },
    { slug: 'rajshahi', nameBn: 'রাজশাহী' },
    { slug: 'all-boards', nameBn: 'সকল বোর্ড' },
  ],
  years: { min: 2015, max: 2025 },
});

const physics = { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' };
const paper1 = { slug: '1st-paper', nameBn: '১ম পত্র', isSingle: false };

/** PUB-13 results for "নিউটনের সূত্র": snippets with highlighted parts, badges, board ’year chips. */
export const MOCK_SEARCH_ITEMS: SearchItemDTO[] = [
  {
    publicCode: 'Q7K2M9Q',
    type: 'MCQ',
    snippet: [
      { text: 'বস্তুর ভরবেগের পরিবর্তনের হার প্রযুক্ত বলের সমানুপাতিক — এটি ', hit: false },
      { text: 'নিউটনের', hit: true },
      { text: ' কোন ', hit: false },
      { text: 'সূত্র', hit: true },
      { text: '?', hit: false },
    ],
    subject: physics,
    paper: paper1,
    chapter: { slug: 'newtonian-mechanics', nameBn: 'নিউটনিয়ান বলবিদ্যা' },
    topic: { slug: 'second-law', nameBn: 'গতির দ্বিতীয় সূত্র' },
    appearances: [
      { bodySlug: 'dhaka', bodyNameBn: 'ঢাকা', isAllBoards: false, year: 2024 },
      { bodySlug: 'rajshahi', bodyNameBn: 'রাজশাহী', isAllBoards: false, year: 2022 },
      { bodySlug: 'all-boards', bodyNameBn: 'সকল বোর্ড', isAllBoards: true, year: 2018 },
    ],
    moreAppearances: 2,
  },
  {
    publicCode: 'Q7K2M9R',
    type: 'CQ',
    snippet: [
      { text: '… একটি গাড়ি হঠাৎ থেমে গেলে যাত্রীরা সামনের দিকে ঝুঁকে পড়ে। ', hit: false },
      { text: 'নিউটনের', hit: true },
      { text: ' প্রথম ', hit: false },
      { text: 'সূত্র', hit: true },
      { text: ' দিয়ে ঘটনাটি ব্যাখ্যা করো …', hit: false },
    ],
    subject: physics,
    paper: paper1,
    chapter: { slug: 'newtonian-mechanics', nameBn: 'নিউটনিয়ান বলবিদ্যা' },
    topic: null,
    appearances: [{ bodySlug: 'dhaka', bodyNameBn: 'ঢাকা', isAllBoards: false, year: 2023 }],
    moreAppearances: 0,
  },
  {
    publicCode: 'Q7K2M9S',
    type: 'MCQ',
    snippet: [
      { text: 'Newton', hit: true },
      { text: '-এর তৃতীয় ', hit: false },
      { text: 'সূত্র', hit: true },
      { text: ' অনুযায়ী ক্রিয়া ও প্রতিক্রিয়া—', hit: false },
    ],
    subject: physics,
    paper: paper1,
    chapter: { slug: 'newtonian-mechanics', nameBn: 'নিউটনিয়ান বলবিদ্যা' },
    topic: { slug: 'third-law', nameBn: 'গতির তৃতীয় সূত্র' },
    appearances: [],
    moreAppearances: 0,
  },
];

export const MOCK_RECENT_SEARCHES = ['নিউটনের সূত্র', 'pH', 'প্রক্ষেপক গতি', 'তাপগতিবিদ্যা'];

// ───────── P2-S4: personal study ─────────

const PHYSICS = { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' };
const CHEMISTRY = { slug: 'chemistry', nameBn: 'রসায়ন' };
const row = (
  publicCode: string,
  excerpt: string,
  subject: { slug: string; nameBn: string },
  paperName: string,
  chapter: string,
) => ({
  publicCode,
  type: 'MCQ' as const,
  excerpt,
  subject,
  paper: { slug: '1st-paper', nameBn: paperName, isSingle: false },
  chapter: { slug: 'ch', nameBn: chapter },
});

const SUBJECT_CHIPS = [
  { ...PHYSICS, count: 12 },
  { ...CHEMISTRY, count: 22 },
];

/** STU-11: ৩৪টি · "রসায়ন ২য় · অধ্যায় ১ · ৩ বার ভুল · গতকাল" (UI_PAGE_INVENTORY preview mock data). */
export const MOCK_MISTAKES: MistakeListDTO = mistakeListSchema.parse({
  items: [
    {
      ...row(
        'Q7MST01',
        '[নমুনা] একটি বস্তুর ভরবেগের পরিবর্তনের হার কিসের সমান?',
        PHYSICS,
        '১ম পত্র',
        'অধ্যায় ২ · নিউটনীয় বলবিদ্যা',
      ),
      wrongCount: 3,
      lastWrongAt: '2026-03-11T08:00:00.000Z',
    },
    {
      ...row(
        'Q7MST02',
        '[নমুনা] অ্যালকোহলের কার্যকরী মূলক কোনটি?',
        CHEMISTRY,
        '২য় পত্র',
        'অধ্যায় ১ · জৈব রসায়ন',
      ),
      wrongCount: 1,
      lastWrongAt: '2026-03-09T08:00:00.000Z',
    },
  ],
  nextCursor:
    'eyJ0IjoiMjAyNi0wMy0wOVQwODowMDowMC4wMDBaIiwiaWQiOiIwMTk0MDAwMC0wMDAwLTcwMDAtODAwMC0wMDAwMDAwMDAwMDEifQ',
  count: 34,
  subjects: SUBJECT_CHIPS,
});

/** STU-12: ১৮৭টি বুকমার্ক, "১৮৭/২০০". */
export const MOCK_BOOKMARKS: BookmarkListDTO = bookmarkListSchema.parse({
  items: [
    {
      ...row(
        'Q7BKM01',
        '[নমুনা] কেন্দ্রমুখী বলের রাশিমালা কোনটি?',
        PHYSICS,
        '১ম পত্র',
        'অধ্যায় ৪ · বৃত্তাকার গতি',
      ),
      bookmarkedAt: '2026-03-12T08:00:00.000Z',
    },
    {
      ...row(
        'Q7BKM02',
        '[নমুনা] pH মান ৭ হলে দ্রবণটি কেমন?',
        CHEMISTRY,
        '১ম পত্র',
        'অধ্যায় ৩ · অম্ল-ক্ষারক',
      ),
      bookmarkedAt: '2026-03-10T08:00:00.000Z',
    },
  ],
  nextCursor: null,
  count: 187,
  limit: 200,
  subjects: SUBJECT_CHIPS,
});

export const MOCK_HOME_STRIPS: HomeStrips = homeStripsSchema.parse({
  resume: {
    href: '/practice/session?source=chapter&subject=physics&paper=1st-paper&chapter=vector',
    subjectNameBn: 'পদার্থবিজ্ঞান',
    paperNameBn: '১ম পত্র',
    chapterNameBn: 'ভেক্টর',
  },
  goal: { answered: 18, goal: 30, met: false },
  streak: { days: 6, freezeAvailable: true },
  notice: {
    id: '0190a000-0000-7000-8000-000000000d01',
    title: '[নমুনা] মডেল টেস্ট ১ শুক্রবার রাত ৯টায়',
    unread: true,
  },
});

/** Status dots on the PUB-06 mock: wrong + bookmarked, correct, then unseen passage members. */
export const MOCK_PERSONAL: PersonalPreview = {
  phase: 'ready',
  items: {
    [PAGE_MCQ.question.publicCode]: { status: 'wrong', bookmarked: true },
    [PAGE_MULTIPLE_COMPLETION.question.publicCode]: { status: 'correct', bookmarked: false },
    Q7PSGA0: { status: 'unseen', bookmarked: false },
    Q7PSGB0: { status: 'unseen', bookmarked: false },
    Q7PSGC0: { status: 'unseen', bookmarked: false },
  },
};
