import type { AttemptStateDTO } from '@/dto/exam/attempt';
import type { HubDTO } from '@/dto/exam/hub';
import type { ExamIntroDTO } from '@/dto/exam/intro';
import type { ResultDTO, ReviewPageDTO } from '@/dto/exam/result';

// Preview-gallery fixtures of the exam screens (STU-03…STU-08, OV-14…OV-18). Fixed ids and times, so screenshots are
// stable. Sample content only; the live-runner fixture carries opaque keys and no correctness at all (PRD N.7).

const id = (n: number) => `018f0000-0000-7000-8000-${String(n).padStart(12, '0')}`;
export const MOCK_ATTEMPT_ID = id(900);
export const MOCK_EXAM_ID = id(901);

const NOW = '2026-03-12T09:00:00.000Z';

const item = (n: number, withStimulus = false): AttemptStateDTO['items'][number] => ({
  itemId: id(n),
  position: n,
  language: 'BN',
  stemHtml: `<p>নমুনা প্রশ্ন ${n}: ভেক্টরের মান কোনটি?</p>`,
  mcqFormat: 'STANDARD',
  marks: 1,
  negativeMarks: 0.25,
  stimulus: withStimulus
    ? { id: id(800), titleBn: 'উদ্দীপক', bodyHtml: '<p>একটি বস্তু ৫ মি/সে বেগে পূর্বদিকে চলছে।</p>' }
    : null,
  options: ['k1', 'k2', 'k3', 'k4'].map((key, i) => ({
    key,
    bodyHtml: `<p>নমুনা অপশন ${i + 1}</p>`,
  })),
});

export const MOCK_ATTEMPT: AttemptStateDTO = {
  kind: 'IN_PROGRESS',
  attemptId: MOCK_ATTEMPT_ID,
  examTitle: 'পদার্থবিজ্ঞান · কাস্টম পরীক্ষা',
  examKind: 'CUSTOM',
  ranked: false,
  startedAt: '2026-03-12T08:30:00.000Z',
  deadlineAt: '2026-03-12T09:24:13.000Z',
  serverNow: NOW,
  durationSeconds: 3000,
  graceSeconds: 30,
  negativeMarking: true,
  deviceStatus: 'ACTIVE',
  leaseEpoch: 1,
  ackSeq: 0,
  items: [item(1), item(2, true), item(3, true), item(4), item(5)],
  saved: [
    { itemId: id(1), optionKey: 'k2' },
    { itemId: id(3), optionKey: 'k4' },
  ],
};

export const MOCK_ATTEMPT_OTHER_DEVICE: AttemptStateDTO = {
  ...MOCK_ATTEMPT,
  deviceStatus: 'OTHER_DEVICE_ACTIVE',
};

export const MOCK_ATTEMPT_RANKED: AttemptStateDTO = { ...MOCK_ATTEMPT, ranked: true };

export const MOCK_HUB: HubDTO = {
  serverNow: NOW,
  open: [
    {
      attemptId: MOCK_ATTEMPT_ID,
      examTitle: 'পদার্থবিজ্ঞান · কাস্টম পরীক্ষা',
      examKind: 'CUSTOM',
      deadlineAt: '2026-03-12T09:24:13.000Z',
    },
  ],
  past: [
    {
      attemptId: id(910),
      examTitle: 'ঢাকা ২০২৫ · পদার্থবিজ্ঞান',
      examKind: 'BOARD_PAPER',
      status: 'SUBMITTED',
      scoreTotal: 21.5,
      maxScore: 25,
      submittedAt: '2026-03-10T09:00:00.000Z',
      releaseAt: null,
    },
    {
      attemptId: id(911),
      examTitle: 'রসায়ন · কাস্টম পরীক্ষা',
      examKind: 'CUSTOM',
      status: 'EXPIRED_EMPTY',
      scoreTotal: null,
      maxScore: 20,
      submittedAt: null,
      releaseAt: null,
    },
  ],
  modelTests: [
    {
      examId: id(920),
      title: 'এইচএসসি ২০২৬ পদার্থ মডেল টেস্ট ১',
      windowStartAt: '2026-03-13T03:00:00.000Z',
      windowEndAt: '2026-03-13T05:00:00.000Z',
      ranked: true,
      premium: false,
      questionCount: 25,
      durationMinutes: 25,
    },
    {
      examId: id(921),
      title: 'রসায়ন ২য় পত্র মডেল টেস্ট ২',
      windowStartAt: null,
      windowEndAt: null,
      ranked: false,
      premium: true,
      questionCount: 30,
      durationMinutes: 30,
    },
  ],
};
export const MOCK_HUB_EMPTY: HubDTO = { ...MOCK_HUB, open: [], past: [], modelTests: [] };

export const MOCK_INTRO: ExamIntroDTO = {
  examId: MOCK_EXAM_ID,
  title: 'ঢাকা ২০২৫ · পদার্থবিজ্ঞান',
  kind: 'BOARD_PAPER',
  questionCount: 25,
  durationMinutes: 25,
  marksPerCorrect: 1,
  negativeMarks: 0,
  ranked: false,
  windowStartAt: null,
  windowEndAt: null,
  premium: false,
  maxAttempts: null,
  attemptsUsed: 0,
  availability: 'OPEN',
  releaseAt: null,
  openAttemptId: null,
};
export const MOCK_INTRO_MODEL: ExamIntroDTO = {
  ...MOCK_INTRO,
  examId: id(920),
  title: 'এইচএসসি ২০২৬ পদার্থ মডেল টেস্ট ১',
  kind: 'MODEL_TEST',
  negativeMarks: 0.25,
  ranked: true,
  windowStartAt: '2026-03-13T03:00:00.000Z',
  windowEndAt: '2026-03-13T05:00:00.000Z',
  premium: true,
  maxAttempts: 1,
  releaseAt: '2026-03-13T16:00:00.000Z',
};

export const MOCK_RESULT: ResultDTO = {
  state: 'READY',
  attemptId: MOCK_ATTEMPT_ID,
  examTitle: 'পদার্থবিজ্ঞান · কাস্টম পরীক্ষা',
  examKind: 'CUSTOM',
  status: 'SUBMITTED',
  lateSyncApplied: false,
  scoreTotal: 21.5,
  maxScore: 25,
  correctCount: 23,
  wrongCount: 2,
  unansweredCount: 0,
  negativeTotal: 0.5,
  secondsUsed: 1380,
  submittedAt: NOW,
  mayUpdate: false,
  chapters: [
    { chapterId: id(1), chapterNo: 1, nameBn: 'ভেক্টর', total: 10, correct: 9 },
    { chapterId: id(2), chapterNo: 2, nameBn: 'গতিবিদ্যা', total: 15, correct: 14 },
  ],
};

const reviewItem = (n: number, correct: boolean | null): ReviewPageDTO['items'][number] => ({
  itemId: id(n),
  position: n,
  publicCode: `Q-${n}`,
  examOnly: false,
  language: 'BN',
  stemHtml: `<p>নমুনা প্রশ্ন ${n}: ভেক্টরের মান কোনটি?</p>`,
  mcqFormat: 'STANDARD',
  stimulus: null,
  marks: 1,
  awardedMarks: correct === true ? 1 : correct === false ? -0.25 : 0,
  isCorrect: correct,
  selectedIndex: correct === null ? null : correct ? 2 : 1,
  correctIndex: 2,
  options: [1, 2, 3, 4].map((o) => ({ bodyHtml: `<p>নমুনা অপশন ${o}</p>`, noteHtml: null })),
  explanation: {
    tier: 1,
    conceptHtml: '<p>নমুনা ধারণা</p>',
    reasoningHtml: '<p>নমুনা যুক্তি</p>',
    misconceptionHtml: null,
  },
  correction: null,
});

export const MOCK_REVIEW: ReviewPageDTO = {
  attemptId: MOCK_ATTEMPT_ID,
  examTitle: 'পদার্থবিজ্ঞান · কাস্টম পরীক্ষা',
  total: 3,
  wrongCount: 1,
  unansweredCount: 1,
  items: [reviewItem(1, true), reviewItem(2, false), reviewItem(3, null)],
  nextAfter: null,
};
