import type { QuestionPreviewDTO } from '@/dto/admin/questions';
import {
  boardChooserSchema,
  boardPaperPageSchema,
  boardPapersSchema,
  boardSubjectsSchema,
  boardYearsSchema,
  questionPageSchema,
  type BoardChooserDTO,
  type BoardPaperPageDTO,
  type BoardPapersDTO,
  type BoardSubjectsDTO,
  type BoardYearsDTO,
  type QuestionPageDTO,
} from '@/dto/public/questions';
import type { RevealDTO } from '@/dto/student/reveal';
import type { HomeBoard } from '@/components/student/home-screen';
import type { RecentPaper } from '@/lib/recent-papers';
import { MOCK_CQ, MOCK_MCQ, MOCK_MULTIPLE_COMPLETION, MOCK_PASSAGE } from './question-mocks';

// Gallery mock data for PUB-01…PUB-07 / OV-09 / OV-10 (UI_PAGE_INVENTORY "Preview mock data"). Built from the
// ADM-08 mocks (real renderRich output) and split the way the live app splits it: the public page DTO, which has no
// answer, and the reveal response. Compiled only with NEXT_PUBLIC_PREVIEW=1.

/** PUB-02 mock: the nine boards and সকল বোর্ড. */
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
