import {
  meSchema,
  noticeListSchema,
  progressSchema,
  type MeDTO,
  type NoticeListDTO,
  type ProgressDTO,
} from '@/dto/student/dashboard';

// Gate 1 mock data for STU-09, STU-10 and STU-14 (P2-S7). Sample content only, in the shape the real DTOs have.

export const MOCK_ME: MeDTO = meSchema.parse({
  profile: { displayName: 'রাফি', hscYear: 2026 },
  plan: { code: 'STUDENT_FREE', nameBn: 'ফ্রি', nameEn: 'Free', isFree: true, endsAt: null },
  goal: { answered: 18, goal: 30, met: false },
  streak: { days: 6, freezeAvailable: true },
  subjects: [
    { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান', total: 240, answered: 96, percent: 40 },
    { slug: 'chemistry', nameBn: 'রসায়ন', total: 180, answered: 54, percent: 30 },
    { slug: 'biology', nameBn: 'জীববিজ্ঞান', total: 200, answered: 0, percent: 0 },
  ],
  weak: [
    {
      subject: { slug: 'chemistry', nameBn: 'রসায়ন' },
      paperNameBn: '২য় পত্র',
      chapterNameBn: 'অধ্যায় ৪',
      accuracy: 48,
      answers: 25,
      href: '/practice/session?source=chapter&subject=chemistry&paper=2nd-paper&chapter=ch4',
    },
    {
      subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
      paperNameBn: '১ম পত্র',
      chapterNameBn: 'অধ্যায় ৩',
      accuracy: 55,
      answers: 31,
      href: '/practice/session?source=chapter&subject=physics&paper=1st-paper&chapter=ch3',
    },
  ],
  exams: [
    {
      attemptId: '0190a000-0000-7000-8000-000000000e01',
      title: '[নমুনা] পদার্থবিজ্ঞান ১ম পত্র · কাস্টম',
      status: 'SUBMITTED',
      scoreTotal: 17.5,
      maxScore: 25,
      at: '2026-03-10T08:00:00.000Z',
    },
    {
      attemptId: '0190a000-0000-7000-8000-000000000e02',
      title: '[নমুনা] মডেল টেস্ট ১',
      status: 'SUBMITTED',
      scoreTotal: null,
      maxScore: 0,
      at: '2026-03-08T08:00:00.000Z',
    },
    {
      attemptId: '0190a000-0000-7000-8000-000000000e03',
      title: '[নমুনা] ঢাকা বোর্ড ২০২৫ · রসায়ন',
      status: 'AUTO_SUBMITTED',
      scoreTotal: 9,
      maxScore: 30,
      at: '2026-03-01T08:00:00.000Z',
    },
  ],
  notice: {
    id: '0190a000-0000-7000-8000-000000000d01',
    title: '[নমুনা] মডেল টেস্ট ১ শুক্রবার রাত ৯টায়',
    unread: true,
  },
});

/** A new student: bars at 0%, no weak chapters, no exams, no notice. */
export const MOCK_ME_EMPTY: MeDTO = meSchema.parse({
  ...MOCK_ME,
  goal: { answered: 0, goal: 30, met: false },
  streak: { days: 0, freezeAvailable: true },
  subjects: MOCK_ME.subjects.map((s) => ({ ...s, answered: 0, percent: 0 })),
  weak: [],
  exams: [],
  notice: null,
});

const chapter = (
  slug: string,
  nameBn: string,
  total: number,
  answered: number,
  answers: number,
  accuracy: number | null,
  weak: boolean,
) => ({
  slug,
  nameBn,
  total,
  answered,
  percent: total > 0 ? Math.floor((answered * 100) / total) : 0,
  answers,
  accuracy,
  weak,
  href: `/practice/session?source=chapter&subject=physics&paper=1st-paper&chapter=${slug}`,
});

export const MOCK_PROGRESS: ProgressDTO = progressSchema.parse({
  subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' },
  answeredTotal: 62,
  papers: [
    {
      slug: '1st-paper',
      nameBn: '১ম পত্র',
      chapters: [
        chapter('ch1', 'অধ্যায় ১ · ভৌত জগৎ', 50, 40, 60, 75, false),
        chapter('ch2', 'অধ্যায় ২ · ভেক্টর', 30, 0, 0, null, false),
        chapter('ch3', 'অধ্যায় ৩ · গতি', 50, 21, 31, 55, true),
        chapter('ch4', 'অধ্যায় ৪ · নিউটনীয় বলবিদ্যা', 0, 0, 0, null, false),
      ],
    },
  ],
});

export const MOCK_PROGRESS_EMPTY: ProgressDTO = progressSchema.parse({
  subject: MOCK_PROGRESS.subject,
  answeredTotal: 0,
  papers: MOCK_PROGRESS.papers.map((p) => ({
    ...p,
    chapters: p.chapters.map((c) => ({
      ...c,
      answered: 0,
      percent: 0,
      answers: 0,
      accuracy: null,
      weak: false,
    })),
  })),
});

export const MOCK_NOTICES: NoticeListDTO = noticeListSchema.parse({
  unread: 2,
  items: [
    {
      id: '0190a000-0000-7000-8000-000000000d01',
      title: '[নমুনা] মডেল টেস্ট ১ শুক্রবার রাত ৯টায়',
      body: '[নমুনা] শুক্রবার রাত ৯টায় মডেল টেস্ট ১ শুরু হবে। সময়মতো ঢুকে পড়ো।',
      pinned: true,
      unread: true,
      startsAt: '2026-03-10T08:00:00.000Z',
    },
    {
      id: '0190a000-0000-7000-8000-000000000d02',
      title: '[নমুনা] নতুন অধ্যায়ের প্রশ্ন যোগ হয়েছে',
      body: '[নমুনা] রসায়ন ২য় পত্রের নতুন প্রশ্ন যোগ হয়েছে।',
      pinned: false,
      unread: true,
      startsAt: '2026-03-05T08:00:00.000Z',
    },
    {
      id: '0190a000-0000-7000-8000-000000000d03',
      title: '[নমুনা] রক্ষণাবেক্ষণের কাজ শেষ',
      body: '[নমুনা] গতকালের রক্ষণাবেক্ষণের কাজ শেষ হয়েছে।',
      pinned: false,
      unread: false,
      startsAt: '2026-02-20T08:00:00.000Z',
    },
  ],
});
