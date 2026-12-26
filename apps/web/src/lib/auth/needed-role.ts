import type { Role } from '@hsc/db';
import { can, type Action, type AuthUser, type Resource } from './authorize';
import { ROUTE_MANIFEST } from './route-manifest';

export type NeededRole = 'STAFF' | 'CONTENT_ADMIN' | 'ADMIN' | 'SUPER_ADMIN';

const LADDER: readonly [Role, NeededRole][] = [
  ['CONTENT_EDITOR', 'STAFF'],
  ['CONTENT_ADMIN', 'CONTENT_ADMIN'],
  ['ADMIN', 'ADMIN'],
  ['SUPER_ADMIN', 'SUPER_ADMIN'],
];

/** Lowest rung of the C.0 matrix that may perform `action`; derived from `can`, never a second table. */
export function neededRoleFor(action: Action, resource: Resource = {}): NeededRole | undefined {
  for (const [role, label] of LADDER) {
    const u: AuthUser = {
      id: 'x',
      status: 'ACTIVE',
      roles: [role],
      emailVerified: true,
      editorSubjectIds: [],
    };
    if (can(u, action, resource)) return label;
  }
  return undefined;
}

/** The action guarding a path: the longest manifest path that is a prefix of it. */
export function neededRoleForPath(pathname: string): NeededRole | undefined {
  const hit = [...ROUTE_MANIFEST]
    .filter((r) => pathname === r.path || pathname.startsWith(r.path + '/'))
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (!hit) return undefined;
  // Only a `scope` (ADM-26: Content Admin reads their own actions) widens who may open a route; an ownership resource
  // (`ownerId`) must not, or every owner-only route would read "staff".
  const probe = hit.resource?.({
    id: 'x',
    status: 'ACTIVE',
    roles: [],
    emailVerified: true,
    editorSubjectIds: [],
  });
  return neededRoleFor(hit.action, probe?.scope ? { scope: probe.scope } : {});
}
