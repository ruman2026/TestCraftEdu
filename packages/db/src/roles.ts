import { Role } from './generated/prisma/client';

export { Role };

/** Highest rank wins when one role must be recorded (AuditLog.actorRole). */
const RANK: Record<Role, number> = {
  STUDENT: 0,
  TEACHER: 1,
  CONTENT_EDITOR: 2,
  CONTENT_ADMIN: 3,
  ADMIN: 4,
  SUPER_ADMIN: 5,
};

/** Staff roles: 12-hour sessions, 12-character passwords, admin access (PRD C.1). TEACHER is not staff. */
export const STAFF_ROLES: readonly Role[] = [
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
];

export function isStaff(roles: readonly Role[]): boolean {
  return roles.some((r) => STAFF_ROLES.includes(r));
}

export function highestRole(roles: readonly Role[]): Role | null {
  let best: Role | null = null;
  for (const r of roles) if (best === null || RANK[r] > RANK[best]) best = r;
  return best;
}
