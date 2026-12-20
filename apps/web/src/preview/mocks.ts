// Gate 1 mocks. No Prisma, auth, network or env imports here: the gallery must run with no backend,
// and the production build must not contain any of this (CI greps for it).
import type { Role } from '@hsc/db';
import type { AuthUser } from '@/lib/auth/authorize';
import type { DeviceSessionDTO } from '@/dto/student/device-session';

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
