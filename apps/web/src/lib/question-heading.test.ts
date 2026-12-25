import { describe, expect, it } from 'vitest';
import { questionPageSchema, type QuestionPageDTO } from '@/dto/public/questions';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import { questionHeading, questionShortTitle, questionTypeLabel } from './question-heading';

// PUB-07 heading and top bar (founder review of PR #33): human-readable context, never the raw publicCode.
const CODE = 'Q7K2M9P';
const appearance = (over: Partial<QuestionPageDTO['appearances'][number]> = {}) => ({
  bodySlug: 'dhaka',
  bodyNameBn: 'ঢাকা',
  isAllBoards: false,
  year: 2025,
  subjectSlug: 'physics',
  subjectNameBn: 'পদার্থবিজ্ঞান',
  paperSlug: 'p1',
  paperNameBn: '১ম পত্র',
  section: 'MCQ' as const,
  questionNumberLabel: '7',
  marks: null,
  ...over,
});
const chapter = {
  subjectSlug: 'physics',
  subjectNameBn: 'পদার্থবিজ্ঞান',
  paperSlug: 'p1',
  paperNameBn: '১ম পত্র',
  chapterSlug: 'c3',
  chapterNameBn: 'গতিবিদ্যা',
};
const page = (over: Partial<QuestionPageDTO> = {}, type: 'MCQ' | 'CQ' = 'MCQ'): QuestionPageDTO =>
  questionPageSchema.parse({
    question: {
      publicCode: CODE,
      type,
      language: 'BN',
      versionNo: 1,
      stemHtml: '<p>প্রশ্ন</p>',
      mcqFormat: type === 'MCQ' ? 'STANDARD' : null,
      difficulty: null,
      marks: 1,
      stimulus: null,
      stimulusOrder: null,
      options: [],
      subQuestions: [],
    },
    appearances: [],
    stimulusSiblings: [],
    chapter: null,
    variations: [],
    ...over,
  });

describe('questionHeading', () => {
  it('primary chapter mapping first: subject + paper · chapter', () => {
    const p = page({ chapter, appearances: [appearance()] });
    expect(questionHeading(p, bn.student.question, 'bn')).toBe('পদার্থবিজ্ঞান ১ম পত্র · গতিবিদ্যা');
  });

  it('else the latest board appearance, year in the UI digits', () => {
    const p = page({ appearances: [appearance()] });
    expect(questionHeading(p, bn.student.question, 'bn')).toBe(
      'ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র',
    );
    expect(questionHeading(p, en.student.question, 'en')).toBe(
      'ঢাকা Board 2025 · পদার্থবিজ্ঞান ১ম পত্র',
    );
  });

  it('all-boards papers keep their own name; one-paper subjects show the subject alone', () => {
    const p = page({
      appearances: [appearance({ bodyNameBn: 'সকল বোর্ড', isAllBoards: true, paperNameBn: null })],
    });
    expect(questionHeading(p, bn.student.question, 'bn')).toBe('সকল বোর্ড ২০২৫ · পদার্থবিজ্ঞান');
    const ict = page({
      chapter: {
        ...chapter,
        subjectNameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি',
        paperSlug: 'single',
        paperNameBn: 'একক পত্র',
        chapterNameBn: 'সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস',
      },
    });
    expect(questionHeading(ict, bn.student.question, 'bn')).toBe(
      'তথ্য ও যোগাযোগ প্রযুক্তি · সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস',
    );
  });

  it('falls back to the question type in both languages', () => {
    expect(questionHeading(page(), bn.student.question, 'bn')).toBe('বহুনির্বাচনি প্রশ্ন');
    expect(questionHeading(page({}, 'CQ'), bn.student.question, 'bn')).toBe('সৃজনশীল প্রশ্ন');
    expect(questionHeading(page(), en.student.question, 'en')).toBe('MCQ Question');
    expect(questionHeading(page({}, 'CQ'), en.student.question, 'en')).toBe('Creative Question');
    expect(questionTypeLabel(page({}, 'CQ'), bn.student.question)).toBe('সৃজনশীল প্রশ্ন');
  });

  it('never contains the publicCode', () => {
    for (const p of [page({ chapter }), page({ appearances: [appearance()] }), page()])
      for (const [q, lang] of [
        [bn.student.question, 'bn'],
        [en.student.question, 'en'],
      ] as const) {
        expect(questionHeading(p, q, lang)).not.toContain(CODE);
        expect(questionShortTitle(p, q)).not.toContain(CODE);
      }
  });
});

describe('questionShortTitle (top bar)', () => {
  it('chapter, else subject and paper, else type', () => {
    expect(questionShortTitle(page({ chapter }), bn.student.question)).toBe('গতিবিদ্যা');
    expect(questionShortTitle(page({ appearances: [appearance()] }), bn.student.question)).toBe(
      'পদার্থবিজ্ঞান ১ম পত্র',
    );
    expect(questionShortTitle(page({}, 'CQ'), en.student.question)).toBe('Creative Question');
  });
});
