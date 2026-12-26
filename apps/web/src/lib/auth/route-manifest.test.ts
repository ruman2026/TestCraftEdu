import { describe, expect, it } from 'vitest';
import type { Role } from '@hsc/db';
import { apiStatus, decideAccess, pageOutcome } from './access';
import { ACTIONS } from './authorize';
import type { AuthUser } from './authorize';
import { ROUTE_MANIFEST } from './route-manifest';

const ALL_ROLES: Role[] = [
  'STUDENT',
  'TEACHER',
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
];
const mk = (roles: Role[], id = 'u1'): AuthUser => ({
  id,
  status: 'ACTIVE',
  roles,
  emailVerified: true,
  editorSubjectIds: [],
});
const allowedRoles = (action: keyof typeof ACTIONS): readonly Role[] => ACTIONS[action].roles;

describe('generated route tests (PRD L.10, N.4.1)', () => {
  for (const route of ROUTE_MANIFEST) {
    describe(`${route.kind} ${route.path} -> ${route.action}${route.planned ? ` (planned ${route.planned.slice})` : ''}`, () => {
      const resourceFor = (u: AuthUser) => route.resource?.(u) ?? {};
      const want = (ok: boolean, unauth = false) =>
        route.kind === 'api'
          ? [ok ? 200 : unauth ? 401 : 403]
          : [ok ? 'render' : unauth ? 'redirect-login' : 'forbidden'];
      const got = (u: AuthUser | null) => {
        const a = decideAccess(u, route.action, u ? resourceFor(u) : {});
        return route.kind === 'api' ? [apiStatus(a)] : [pageOutcome(a)];
      };

      it('guest: 401 (api) or redirect to sign-in (page)', () => {
        expect(got(null)).toEqual(want(false, true));
      });

      it('suspended user is treated as a guest', () => {
        expect(got({ ...mk(['SUPER_ADMIN']), status: 'SUSPENDED' })).toEqual(want(false, true));
      });

      for (const role of ALL_ROLES) {
        const ok = allowedRoles(route.action).includes(role);
        it(`${role} alone: ${ok ? 'allowed' : '403'}`, () => {
          expect(got(mk([role]))).toEqual(want(ok));
        });
      }

      // Only an ownership resource (`ownerId`) is "someone else's"; a `scope` (ADM-26) is not an owner check.
      if (route.resource?.(mk([], 'someone-else')).ownerId !== undefined) {
        it("another user's resource: 403 even for Super Admin", () => {
          const a = decideAccess(
            mk(['SUPER_ADMIN'], 'me'),
            route.action,
            route.resource!(mk([], 'someone-else')),
          );
          expect(apiStatus(a)).toBe(403);
        });
      }
    });
  }

  it('B.1 #9: Content Editor cannot open import or academic-structure routes; Student cannot open any admin route', () => {
    const editor = mk(['CONTENT_EDITOR']);
    for (const r of ROUTE_MANIFEST.filter(
      (x) => x.action === 'import.run' || x.action === 'academic.manage',
    )) {
      expect(pageOutcome(decideAccess(editor, r.action))).toBe('forbidden');
    }
    for (const r of ROUTE_MANIFEST.filter((x) => x.path.startsWith('/admin'))) {
      expect(apiStatus(decideAccess(mk(['STUDENT']), r.action))).toBe(403);
    }
  });
});
