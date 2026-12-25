import { reportGroupsSchema, type ReportGroupsDTO } from '@/dto/admin/reports';
import { myReportsSchema, type MyReportsDTO } from '@/dto/student/reports';

// Gate 1 mock data for STU-13 and ADM-14 (P2-S5). Sample content only, in the shape the real DTOs have.

export const MOCK_MY_REPORTS: MyReportsDTO = myReportsSchema.parse({
  items: [
    {
      id: '0190a000-0000-7000-8000-000000000c01',
      publicCode: 'Q3RT8WX',
      excerpt: '[নমুনা] কেন্দ্রমুখী বলের রাশিমালা কোনটি?',
      category: 'WRONG_ANSWER',
      status: 'FIXED',
      resolutionNote: 'সঠিক উত্তরটি বদলে দেওয়া হয়েছে। জানানোর জন্য ধন্যবাদ।',
      createdAt: '2026-01-10T08:00:00.000Z',
      resolvedAt: '2026-01-12T08:00:00.000Z',
    },
    {
      id: '0190a000-0000-7000-8000-000000000c02',
      publicCode: 'Q7BKM02',
      excerpt: '[নমুনা] pH মান ৭ হলে দ্রবণটি কেমন?',
      category: 'TYPO',
      status: 'IN_REVIEW',
      resolutionNote: null,
      createdAt: '2026-03-10T08:00:00.000Z',
      resolvedAt: null,
    },
    {
      id: '0190a000-0000-7000-8000-000000000c03',
      publicCode: 'Q5HJ4NP',
      excerpt: '[নমুনা] নিউটনের দ্বিতীয় সূত্র অনুযায়ী বল = ?',
      category: 'WRONG_EXPLANATION',
      status: 'REJECTED',
      resolutionNote: 'ব্যাখ্যাটি পাঠ্যবইয়ের সাথে মিলছে, তাই বদলানো হয়নি।',
      createdAt: '2026-03-01T08:00:00.000Z',
      resolvedAt: '2026-03-02T08:00:00.000Z',
    },
    {
      id: '0190a000-0000-7000-8000-000000000c04',
      publicCode: null,
      excerpt: null,
      category: 'COPYRIGHT',
      status: 'OPEN',
      resolutionNote: null,
      createdAt: '2026-03-11T08:00:00.000Z',
      resolvedAt: null,
    },
    {
      id: '0190a000-0000-7000-8000-000000000c05',
      publicCode: 'Q2MN6QR',
      excerpt: '[নমুনা] একটি প্রশ্ন যা আগেও আছে',
      category: 'DUPLICATE',
      status: 'DUPLICATE',
      resolutionNote: 'প্রশ্নটি আগেই একত্র করা আছে।',
      createdAt: '2026-02-20T08:00:00.000Z',
      resolvedAt: '2026-02-21T08:00:00.000Z',
    },
  ],
  nextCursor: 'bW9yZQ',
});

export const MOCK_REPORT_GROUPS: ReportGroupsDTO = reportGroupsSchema.parse({
  groups: [
    {
      publicCode: 'Q3RT8WX',
      excerpt: '[নমুনা] কেন্দ্রমুখী বলের রাশিমালা কোনটি?',
      questionStatus: 'PUBLISHED',
      currentVersionNo: 2,
      total: 4,
      signedIn: 3,
      oldestAt: '2026-03-10T05:00:00.000Z',
      ageHours: 52,
      overdue: true,
      reports: [
        {
          id: '0190a000-0000-7000-8000-000000000d01',
          category: 'WRONG_ANSWER',
          status: 'OPEN',
          comment: 'উত্তর গ হওয়ার কথা, খ দেওয়া আছে।',
          reporter: 'student',
          versionNo: 1,
          createdAt: '2026-03-10T05:00:00.000Z',
        },
        {
          id: '0190a000-0000-7000-8000-000000000d02',
          category: 'WRONG_ANSWER',
          status: 'IN_REVIEW',
          comment: null,
          reporter: 'student',
          versionNo: 2,
          createdAt: '2026-03-11T05:00:00.000Z',
        },
        {
          id: '0190a000-0000-7000-8000-000000000d03',
          category: 'OTHER',
          status: 'OPEN',
          comment: 'সূত্রটা ঠিকমতো দেখা যাচ্ছে না।',
          reporter: 'guest',
          versionNo: 2,
          createdAt: '2026-03-11T09:00:00.000Z',
        },
      ],
    },
    {
      publicCode: 'Q7BKM02',
      excerpt: '[নমুনা] pH মান ৭ হলে দ্রবণটি কেমন?',
      questionStatus: 'PUBLISHED',
      currentVersionNo: 1,
      total: 1,
      signedIn: 1,
      oldestAt: '2026-03-12T05:00:00.000Z',
      ageHours: 4,
      overdue: false,
      reports: [
        {
          id: '0190a000-0000-7000-8000-000000000d04',
          category: 'COPYRIGHT',
          status: 'OPEN',
          comment: 'এটা একটি প্রকাশিত বই থেকে হুবহু নেওয়া।',
          reporter: 'student',
          versionNo: 1,
          createdAt: '2026-03-12T05:00:00.000Z',
        },
      ],
    },
  ],
  nextCursor: 'bW9yZQ',
  openCount: 2,
});
