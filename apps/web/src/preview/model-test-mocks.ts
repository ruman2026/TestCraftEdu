import type {
  ModelTestEditorDTO,
  ModelTestListDTO,
  PickerFiltersDTO,
  PickerPageDTO,
} from '@/dto/admin/model-tests';

// ADM-23 / ADM-24 / OV-42 / OV-43 preview data (UI_PAGE_INVENTORY mock data): "এইচএসসি ২০২৬ পদার্থ মডেল টেস্ট ১ ·
// PUBLISHED · র‍্যাঙ্কড", "২৫ প্রশ্ন, ২৫ মিনিট, −০.২৫, ফল প্রকাশ রাত ১০টা". Fake ids and codes only.

const id = (n: number) => `018f0000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const MOCK_MT_LIST: ModelTestListDTO = {
  items: [
    {
      id: id(701),
      title: 'এইচএসসি ২০২৬ পদার্থ মডেল টেস্ট ১',
      status: 'PUBLISHED',
      windowStartAt: '2026-03-13T03:00:00.000Z',
      windowEndAt: '2026-03-13T05:00:00.000Z',
      ranked: true,
      premium: false,
      questionCount: 25,
      attemptCount: 412,
    },
    {
      id: id(702),
      title: 'রসায়ন ২য় পত্র মডেল টেস্ট ২',
      status: 'DRAFT',
      windowStartAt: null,
      windowEndAt: null,
      ranked: false,
      premium: true,
      questionCount: 12,
      attemptCount: 0,
    },
    {
      id: id(703),
      title: 'এইচএসসি ২০২৬ জীববিজ্ঞান মডেল টেস্ট ০',
      status: 'CLOSED',
      windowStartAt: '2026-02-20T03:00:00.000Z',
      windowEndAt: '2026-02-20T05:00:00.000Z',
      ranked: true,
      premium: true,
      questionCount: 30,
      attemptCount: 1280,
    },
  ],
  nextCursor: null,
};

const q = (
  n: number,
  over: Partial<ModelTestEditorDTO['questions'][number]> = {},
): ModelTestEditorDTO['questions'][number] => ({
  position: n,
  publicCode: `Q${String(7000 + n)
    .padStart(6, '0')
    .slice(-6)}`.slice(0, 7),
  excerpt: 'একটি সরল দোলকের কার্যকর দৈর্ঘ্য চার গুণ করলে এর পর্যায়কাল কত গুণ হবে?',
  examOnly: false,
  stimulusGroupId: null,
  stimulusOrder: null,
  chapterLabel: 'পদার্থবিজ্ঞান · ১ম পত্র · পর্যায়বৃত্ত গতি',
  pinnedVersionNo: 1,
  outdated: false,
  eligible: true,
  ...over,
});

const SETTINGS: ModelTestEditorDTO['settings'] = {
  title: 'এইচএসসি ২০২৬ পদার্থ মডেল টেস্ট ১',
  durationMinutes: 25,
  marksPerCorrect: 1,
  negativeMarksPerWrong: 0.25,
  ranked: true,
  shuffleQuestions: true,
  shuffleOptions: true,
  maxAttemptsPerUser: 1,
  windowStartAt: '2026-03-13T03:00:00.000Z',
  windowEndAt: '2026-03-13T05:00:00.000Z',
  resultReleaseAt: '2026-03-13T16:00:00.000Z',
  requiredFeature: null,
};

const BLOCK = id(790);
export const MOCK_MT_EDITOR: ModelTestEditorDTO = {
  id: id(702),
  status: 'DRAFT',
  attemptCount: 0,
  settings: SETTINGS,
  questions: [
    q(1),
    q(2, { examOnly: true }),
    q(3, { stimulusGroupId: BLOCK, stimulusOrder: 1, outdated: true, pinnedVersionNo: 1 }),
    q(4, { stimulusGroupId: BLOCK, stimulusOrder: 2 }),
    q(5, { stimulusGroupId: BLOCK, stimulusOrder: 3 }),
    q(6, { eligible: false }),
  ],
};
export const MOCK_MT_EDITOR_EMPTY: ModelTestEditorDTO = { ...MOCK_MT_EDITOR, questions: [] };
export const MOCK_MT_EDITOR_PUBLISHED: ModelTestEditorDTO = {
  ...MOCK_MT_EDITOR,
  id: id(701),
  status: 'PUBLISHED',
  attemptCount: 412,
  questions: [q(1), q(2, { examOnly: true }), q(3), q(4)],
};
export const MOCK_MT_EDITOR_CLEAN: ModelTestEditorDTO = {
  ...MOCK_MT_EDITOR,
  questions: [q(1), q(2, { examOnly: true }), q(3)],
};

export const MOCK_PICKER_FILTERS: PickerFiltersDTO = {
  subjects: [
    { code: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
    { code: 'chemistry', nameBn: 'রসায়ন' },
  ],
  papers: [
    { id: id(710), subjectCode: 'physics', nameBn: '১ম পত্র' },
    { id: id(711), subjectCode: 'chemistry', nameBn: '২য় পত্র' },
  ],
  chapters: [{ id: id(720), paperId: id(710), nameBn: 'পর্যায়বৃত্ত গতি' }],
  topics: [{ id: id(730), chapterId: id(720), nameBn: 'সরল দোলক' }],
};

const pi = (
  code: string,
  over: Partial<PickerPageDTO['items'][number]> = {},
): PickerPageDTO['items'][number] => ({
  publicCode: code,
  excerpt: 'সরল ছন্দিত গতিতে কোনো কণার সর্বোচ্চ বেগ কোথায় হয়?',
  examOnly: false,
  chapterLabel: 'পদার্থবিজ্ঞান · ১ম পত্র · পর্যায়বৃত্ত গতি',
  stimulusGroupId: null,
  blockSize: 1,
  alreadyAdded: false,
  ...over,
});
export const MOCK_PICKER_PAGE: PickerPageDTO = {
  items: [
    pi('Q3RT8WX'),
    pi('Q7BKM02', { examOnly: true }),
    pi('Q4HN6ZA', { stimulusGroupId: BLOCK, blockSize: 3 }),
    pi('Q5HN6ZB', { stimulusGroupId: BLOCK, blockSize: 3 }),
    pi('Q9CD2EF', { alreadyAdded: true }),
  ],
  nextCursor: id(799),
};
export const MOCK_PICKER_EMPTY: PickerPageDTO = { items: [], nextCursor: null };
