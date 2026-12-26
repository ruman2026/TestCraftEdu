import { describe, expect, it } from 'vitest';
import type { Role } from '@hsc/db';
import type { AuthUser } from '@/lib/auth/authorize';
import { canStartImport, visibleNav } from './admin-nav';

const u = (roles: Role[]): AuthUser => ({
  id: 'u',
  status: 'ACTIVE',
  roles,
  emailVerified: true,
  editorSubjectIds: [],
});
const keys = (roles: Role[], includeUnbuilt = true) =>
  visibleNav(u(roles), { includeUnbuilt }).map((i) => i.key);

describe('admin nav (ADM-01, B.1 criterion 9)', () => {
  it('Content Editor sees no import or academic entries; Content Admin sees them', () => {
    expect(keys(['CONTENT_EDITOR'])).toEqual([
      'home',
      'questions',
      'duplicates',
      'bulkActions',
      'reports',
    ]);
    expect(keys(['CONTENT_ADMIN'])).toEqual([
      'home',
      'academic',
      'examBodies',
      'examSources',
      'imports',
      'questions',
      'duplicates',
      'bulkActions',
      'reports',
      'modelTests',
      'audit',
    ]);
  });
  it('a student sees nothing (they never reach /admin)', () => {
    expect(keys(['STUDENT'])).toEqual([]);
  });
  it('Admin (payments role) sees Home, the read-only question list, Reports, Model tests, Payments, Plans and Receiving accounts', () => {
    expect(keys(['ADMIN'])).toEqual([
      'home',
      'questions', // question.view: read-only, no edit/duplicates/bulk entries (P2-S9a)
      'reports',
      'modelTests',
      'payments',
      'plans',
      'paymentAccounts',
      'users', // P2-S9b: user.view
      'notices', // notice.manage
      'audit', // audit.view (everything for Admin)
    ]);
    // Content roles never see the money screens (P2-S8b, 403 on the routes too).
    expect(keys(['CONTENT_ADMIN'])).not.toContain('payments');
    expect(keys(['CONTENT_EDITOR'])).not.toContain('plans');
  });
  it('production hides unbuilt screens: every listed screen exists as of P2-S9b', () => {
    expect(keys(['SUPER_ADMIN'], false)).toEqual([
      'home',
      'academic',
      'examBodies',
      'examSources',
      'imports',
      'questions',
      'duplicates',
      'bulkActions',
      'reports',
      'modelTests',
      'payments',
      'plans',
      'paymentAccounts',
      'users',
      'notices',
      'settings', // settings.manage: Super Admin only
      'audit',
    ]);
    expect(keys(['CONTENT_ADMIN'], false)).toEqual([
      'home',
      'academic',
      'examBodies',
      'examSources',
      'imports',
      'questions',
      'duplicates',
      'bulkActions',
      'reports',
      'modelTests',
      'audit', // own actions only (ADM-26)
    ]);
    // A Content Editor works questions but cannot open import, academic or exam-source screens (B.1 criterion 9).
    expect(keys(['CONTENT_EDITOR'], false)).toEqual([
      'home',
      'questions',
      'duplicates',
      'bulkActions',
      'reports',
    ]);
    expect(canStartImport(u(['CONTENT_ADMIN']))).toBe(true);
    expect(canStartImport(u(['CONTENT_EDITOR']))).toBe(false);
    expect(canStartImport(u(['CONTENT_ADMIN']), { includeUnbuilt: true })).toBe(true);
    expect(canStartImport(u(['CONTENT_EDITOR']), { includeUnbuilt: true })).toBe(false);
  });
});
