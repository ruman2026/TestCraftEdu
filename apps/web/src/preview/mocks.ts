// Gate 1 mocks. No Prisma, auth, network or env imports here: the gallery must run with no backend,
// and the production build must not contain any of this (CI greps for it).
import type { Role } from '@hsc/db';
import type { AuthUser } from '@/lib/auth/authorize';
import type { DeviceSessionDTO } from '@/dto/student/device-session';
import type {
  AcademicNodeDTO,
  ExamBodyDTO,
  GroupOptionDTO,
  NodeStatus,
} from '@/dto/admin/academic';

export const PREVIEW_NOW = '2026-12-20T10:00:00.000Z';

const ago = (mins: number) => new Date(Date.parse(PREVIEW_NOW) - mins * 60_000).toISOString();

export const SESSIONS_MANY: DeviceSessionDTO[] = [
  {
    id: '0190a000-0000-7000-8000-000000000001',
    browser: 'Chrome',
    os: 'Android',
    lastActiveAt: ago(0),
    isCurrent: true,
  },
  {
    id: '0190a000-0000-7000-8000-000000000002',
    browser: 'Chrome',
    os: 'Windows',
    lastActiveAt: ago(180),
    isCurrent: false,
  },
  {
    id: '0190a000-0000-7000-8000-000000000003',
    browser: 'Safari',
    os: 'iOS',
    lastActiveAt: ago(60 * 24 * 3),
    isCurrent: false,
  },
];
export const SESSIONS_ONLY_THIS: DeviceSessionDTO[] = SESSIONS_MANY.slice(0, 1);

export function mockUser(role: Role | 'GUEST'): { user: AuthUser; displayName: string } {
  const roles: Role[] = role === 'GUEST' ? [] : [role];
  return {
    displayName: 'রুমান আহমেদ',
    user: {
      id: '0190a000-0000-7000-8000-0000000000aa',
      status: 'ACTIVE',
      roles,
      emailVerified: true,
      editorSubjectIds: [],
    },
  };
}

export const STAFF_ROLES_FOR_PREVIEW = [
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
] as const;
export const SUPPORT_CONTACT = 'support@testcraftedu.com';
export const REFERENCE_ID = '3817204956';

// ── P1-S3 (ADM-02, ADM-03, OV-01 to OV-03) ──────────────────────────────────────────────────────
// Shaped like the real seed (HSC Science down to papers) plus the one chapter and topic the
// inventory names for ADM-02. Nothing else is invented: real chapters arrive from the NCTB list.

const mkNode = (
  id: string,
  kind: AcademicNodeDTO['kind'],
  nameBn: string,
  nameEn: string,
  sortOrder: number,
  extra: Partial<AcademicNodeDTO> = {},
  children: AcademicNodeDTO[] = [],
): AcademicNodeDTO => ({
  id,
  kind,
  nameBn,
  nameEn,
  slug: null,
  code: null,
  number: null,
  status: 'ACTIVE',
  sortOrder,
  questionCount: 0,
  children,
  ...extra,
});

const papers = (subject: string, slug: string): AcademicNodeDTO[] =>
  [
    mkNode(`${subject}-p1`, 'paper', '১ম পত্র', '1st Paper', 1, { number: 1, slug: '1st-paper' }),
    mkNode(`${subject}-p2`, 'paper', '২য় পত্র', '2nd Paper', 2, { number: 2, slug: '2nd-paper' }),
  ].map((p) => ({ ...p, slug: p.slug ?? slug }));

export const ACADEMIC_GROUP_OPTIONS: GroupOptionDTO[] = [
  { id: 'grp-science', code: 'SCIENCE', nameBn: 'বিজ্ঞান', nameEn: 'Science' },
];

const physicsPapers = papers('phy', 'physics');
physicsPapers[0]!.children = [
  mkNode(
    'phy-ch3',
    'chapter',
    'গতিবিদ্যা',
    'Dynamics',
    3,
    { number: 3, slug: 'dynamics', questionCount: 312, freePreviewPercent: 50 },
    [
      mkNode('phy-ch3-t1', 'topic', 'প্রক্ষেপক গতি', 'Projectile motion', 1, {
        slug: 'projectile-motion',
        questionCount: 312,
      }),
    ],
  ),
];

const subj = (
  id: string,
  code: string,
  slug: string,
  bn: string,
  en: string,
  order: number,
  comp: boolean,
  kids: AcademicNodeDTO[],
) =>
  mkNode(
    id,
    'subject',
    bn,
    en,
    order,
    {
      code,
      slug,
      groups: [{ groupId: 'grp-science', isCompulsory: comp }],
      questionCount: id === 'phy' ? 312 : 0,
    },
    kids,
  );

export const ACADEMIC_TREE: AcademicNodeDTO[] = [
  mkNode(
    'lvl-hsc',
    'level',
    'এইচএসসি',
    'HSC',
    1,
    { code: 'HSC', slug: 'hsc', questionCount: 312 },
    [
      mkNode(
        'cur-2013',
        'curriculum',
        'এনসিটিবি এইচএসসি ২০১৩ সিলেবাস',
        'NCTB HSC 2013 Syllabus',
        1,
        { code: 'NCTB_2013', effectiveFromYear: 2013, effectiveToYear: null, questionCount: 312 },
        [
          subj('phy', 'PHY', 'physics', 'পদার্থবিজ্ঞান', 'Physics', 1, true, physicsPapers),
          subj(
            'chem',
            'CHEM',
            'chemistry',
            'রসায়ন',
            'Chemistry',
            2,
            true,
            papers('chem', 'chemistry'),
          ),
          subj(
            'hmath',
            'HMATH',
            'higher-math',
            'উচ্চতর গণিত',
            'Higher Mathematics',
            3,
            false,
            papers('hmath', 'higher-math'),
          ),
          subj('bio', 'BIO', 'biology', 'জীববিজ্ঞান', 'Biology', 4, false, papers('bio', 'biology')),
          subj('ict', 'ICT', 'ict', 'তথ্য ও যোগাযোগ প্রযুক্তি', 'ICT', 5, true, [
            mkNode('ict-p0', 'paper', 'একক পত্র', 'Single Paper', 1, { number: 0, slug: 'single' }),
          ]),
        ],
      ),
    ],
  ),
];

/** A subtree under a hidden subject, to show the "hidden above" note without any status cascade. */
export const ACADEMIC_TREE_WITH_HIDDEN: AcademicNodeDTO[] = (() => {
  const t = structuredClone(ACADEMIC_TREE);
  const cur = t[0]?.children[0];
  const bio = cur?.children.find((s) => s.id === 'bio');
  if (bio) bio.status = 'HIDDEN' satisfies NodeStatus;
  return t;
})();

const body = (
  id: string,
  code: string,
  slug: string,
  bn: string,
  en: string,
  order: number,
  extra: Partial<ExamBodyDTO> = {},
): ExamBodyDTO => ({
  id,
  type: 'EDUCATION_BOARD',
  code,
  slug,
  nameBn: bn,
  nameEn: en,
  status: 'ACTIVE',
  sortOrder: order,
  sourceCount: 0,
  archiveBlocked: code === 'ALL_BOARDS',
  ...extra,
});

export const EXAM_BODIES: ExamBodyDTO[] = [
  body('b-dha', 'DHA', 'dhaka', 'ঢাকা', 'Dhaka', 1, { sourceCount: 9 }),
  body('b-raj', 'RAJ', 'rajshahi', 'রাজশাহী', 'Rajshahi', 2),
  body('b-cum', 'CUM', 'cumilla', 'কুমিল্লা', 'Cumilla', 3),
  body('b-jes', 'JES', 'jashore', 'যশোর', 'Jashore', 4),
  body('b-ctg', 'CTG', 'chattogram', 'চট্টগ্রাম', 'Chattogram', 5),
  body('b-bar', 'BAR', 'barishal', 'বরিশাল', 'Barishal', 6),
  body('b-syl', 'SYL', 'sylhet', 'সিলেট', 'Sylhet', 7),
  body('b-din', 'DIN', 'dinajpur', 'দিনাজপুর', 'Dinajpur', 8),
  body('b-mym', 'MYM', 'mymensingh', 'ময়মনসিংহ', 'Mymensingh', 9),
  body('b-all', 'ALL_BOARDS', 'all-boards', 'সকল বোর্ড', 'All Boards', 10),
  body('b-du', 'DU', 'du', 'ঢাকা বিশ্ববিদ্যালয়', 'University of Dhaka', 11, {
    type: 'UNIVERSITY',
    status: 'HIDDEN',
  }),
];
