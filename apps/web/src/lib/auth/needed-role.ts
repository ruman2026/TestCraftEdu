import type { Role } from '@hsc/db';
import { can, type Action, type AuthUser } from './authorize';
import { ROUTE_MANIFEST } from './route-manifest';

export type NeededRole = 'STAFF' | 'CONTENT_ADMIN' | 'ADMIN' | 'SUPER_ADMIN';

const LADDER: readonly [Role, NeededRole][] = [
  ['CONTENT_EDITOR', 'STAFF'],
  ['CONTENT_ADMIN', 'CONTENT_ADMIN'],
  ['ADMIN', 'ADMIN'],
  ['SUPER_ADMIN', 'SUPER_ADMIN'],
];

/** Lowest rung of the C.0 matrix that may perform `action`; derived from `can`, never a second table. */
export function neededRoleFor(action: Action): NeededRole | undefined {
  for (const [role, label] of LADDER) {
    const u: AuthUser = {
      id: 'x',
      status: 'ACTIVE',
      roles: [role],
      emailVerified: true,
      editorSubjectIds: [],
    };
    if (can(u, action)) return label;
  }
  return undefined;
}

/** The action guarding a path: the longest manifest path that is a prefix of it. */
export function neededRoleForPath(pathname: string): NeededRole | undefined {
  const hit = [...ROUTE_MANIFEST]
    .filter((r) => pathname === r.path || pathname.startsWith(r.path + '/'))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return hit ? neededRoleFor(hit.action) : undefined;
}
