import type { QuestionPreviewDTO } from '@/dto/admin/questions';
import { questionPageSchema, type QuestionPageDTO } from '@/dto/public/questions';
import type { RevealDTO } from '@/dto/student/reveal';
import type { HomeBoard } from '@/components/student/home-screen';
import { MOCK_CQ, MOCK_MCQ, MOCK_MULTIPLE_COMPLETION, MOCK_PASSAGE } from './question-mocks';

// Gallery mock data for PUB-01 / PUB-07 / OV-09 / OV-10 (UI_PAGE_INVENTORY "Preview mock data"). Built from the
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
