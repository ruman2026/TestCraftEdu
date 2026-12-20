import { describe, expect, it } from 'vitest';
import { apiStatus, decideAccess, pageOutcome, safeNextPath } from './access';
import type { AuthUser } from './authorize';

const u = (roles: AuthUser['roles'], status: AuthUser['status'] = 'ACTIVE'): AuthUser => ({
  id: 'u',
  status,
  roles,
  emailVerified: true,
  editorSubjectIds: [],
});

describe('decideAccess / mapping', () => {
  it('guest -> 401 / redirect; wrong role -> 403 / forbidden page; right role -> 200 / render', () => {
    const guest = decideAccess(null, 'admin.access');
    expect(apiStatus(guest)).toBe(401);
    expect(pageOutcome(guest)).toBe('redirect-login');
    const student = decideAccess(u(['STUDENT']), 'admin.access');
    expect(apiStatus(student)).toBe(403);
    expect(pageOutcome(student)).toBe('forbidden');
    const staff = decideAccess(u(['CONTENT_EDITOR']), 'admin.access');
    expect(apiStatus(staff)).toBe(200);
    expect(pageOutcome(staff)).toBe('render');
  });
  it('a suspended staff user is a guest (401), not a 403', () => {
    expect(apiStatus(decideAccess(u(['SUPER_ADMIN'], 'SUSPENDED'), 'admin.access'))).toBe(401);
  });
});

describe('safeNextPath (open redirect)', () => {
  it.each([
    ['/admin', '/admin'],
    ['/me/devices?x=1', '/me/devices?x=1'],
    ['https://evil.example', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['javascript:alert(1)', '/'],
    ['/ok\nSet-Cookie: a=b', '/'],
    ['', '/'],
    [null, '/'],
  ])('%s -> %s', (input, expected) => expect(safeNextPath(input as string | null)).toBe(expected));
});
