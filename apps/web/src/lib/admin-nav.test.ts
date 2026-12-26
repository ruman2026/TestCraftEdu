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
    expect(keys(['CONTENT_EDITOR'])).toEqual(['home', 'questions', 'reports']);
    expect(keys(['CONTENT_ADMIN'])).toEqual([
      'home',
      'academic',
      'examBodies',
      'imports',
      'questions',
      'reports',
      'modelTests',
    ]);
  });
  it('a student sees nothing (they never reach /admin)', () => {
    expect(keys(['STUDENT'])).toEqual([]);
  });
  it('Admin (payments role) sees Home, Reports, Model tests, Payments, Plans and Receiving accounts', () => {
    expect(keys(['ADMIN'])).toEqual([
      'home',
      'reports',
      'modelTests',
      'payments',
      'plans',
      'paymentAccounts',
    ]);
    // Content roles never see the money screens (P2-S8b, 403 on the routes too).
    expect(keys(['CONTENT_ADMIN'])).not.toContain('payments');
    expect(keys(['CONTENT_EDITOR'])).not.toContain('plans');
  });
  it('production hides unbuilt screens: Home, P1-S3, P1-S6 imports, the P1-S8 question list and the P2-S5 reports queue exist so far', () => {
    expect(keys(['SUPER_ADMIN'], false)).toEqual([
      'home',
      'academic',
      'examBodies',
      'imports',
      'questions',
      'reports',
      'modelTests',
      'payments',
      'plans',
      'paymentAccounts',
    ]);
    expect(keys(['CONTENT_ADMIN'], false)).toEqual([
      'home',
      'academic',
      'examBodies',
      'imports',
      'questions',
      'reports',
      'modelTests',
    ]);
    // A Content Editor reads questions (question.edit) but cannot open import or academic screens (B.1 criterion 9).
    expect(keys(['CONTENT_EDITOR'], false)).toEqual(['home', 'questions', 'reports']);
    expect(canStartImport(u(['CONTENT_ADMIN']))).toBe(true);
    expect(canStartImport(u(['CONTENT_EDITOR']))).toBe(false);
    expect(canStartImport(u(['CONTENT_ADMIN']), { includeUnbuilt: true })).toBe(true);
    expect(canStartImport(u(['CONTENT_EDITOR']), { includeUnbuilt: true })).toBe(false);
  });
});
