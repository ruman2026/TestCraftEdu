// Student navigation (PRD K.1, DESIGN_SYSTEM §3.2 / §3.5): exactly five destinations, routes from
// UI_PAGE_INVENTORY §A.0. Routes of later slices (practice P2-S2, exams P2-S6, me P2-S7, chapters P2-S1d) are linked
// now and answer 404 until their slice lands.

export type StudentTab = 'home' | 'board' | 'practice' | 'exams' | 'me';

export const STUDENT_TABS: ReadonlyArray<{ key: StudentTab; href: string }> = [
  { key: 'home', href: '/' }, // PUB-01
  { key: 'board', href: '/board' }, // PUB-02
  { key: 'practice', href: '/practice' }, // STU-01
  { key: 'exams', href: '/exams' }, // STU-03
  { key: 'me', href: '/me' }, // STU-09
];

/** Other student routes the shell and Home link to. */
export const STUDENT_ROUTES = {
  search: '/search', // PUB-13 (P2-S3)
  chapters: '/hsc', // PUB-08 (P2-S1c)
  mistakes: '/me/mistakes', // STU-11 (P2-S4)
  bookmarks: '/me/bookmarks', // STU-12 (P2-S4)
  settings: '/me/settings', // STU-15 (P2-S4)
  reports: '/me/reports', // STU-13 (P2-S5)
  notices: '/me/notices', // STU-14 (P2-S7)
  me: '/me', // STU-09 (P2-S7)
  practice: '/practice', // STU-01
  progress: (subjectSlug: string) => `/me/progress/${encodeURIComponent(subjectSlug)}`, // STU-10 (P2-S7)
  devices: '/me/devices', // AUTH-06
  pricing: '/pricing', // PUB-14 (P2-S8a)
  payments: '/me/payments', // STU-17 (P2-S8a)
  premium: (planCode: string) => `/premium/${encodeURIComponent(planCode)}`, // STU-16 (P2-S8a)
  board: (bodySlug: string) => `/board/${encodeURIComponent(bodySlug)}`, // PUB-03 (P2-S1c)
  question: (publicCode: string) => `/q/${publicCode}`, // PUB-07
} as const;

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/**
 * The tab that owns a path; `null` when none does (a question page can be reached from several tabs, so it
 * marks none rather than guess).
 */
export function activeTab(pathname: string | null | undefined): StudentTab | null {
  if (!pathname) return null;
  if (pathname === '/') return 'home';
  if (under(pathname, '/board')) return 'board';
  if (under(pathname, '/practice') || under(pathname, '/hsc')) return 'practice';
  if (under(pathname, '/exams')) return 'exams';
  if (under(pathname, '/me') || under(pathname, '/premium') || under(pathname, '/pricing'))
    return 'me';
  return null;
}
