import { isStaff, type Role } from '@hsc/db';

/** PRD C.1: 30-day rolling sessions for students, 12-hour absolute sessions for staff roles. */
export const STUDENT_SESSION_SECONDS = 30 * 24 * 60 * 60;
export const STAFF_SESSION_SECONDS = 12 * 60 * 60;
/** How often a student session's rolling expiry is written back (also the "last active" granularity). */
export const SESSION_UPDATE_AGE_SECONDS = 60 * 60;

/** PRD C.1 (founder-approved): 8 for students, 12 for staff; Better Auth's global cap is 128. */
export const STUDENT_MIN_PASSWORD = 8;
export const STAFF_MIN_PASSWORD = 12;
export const MAX_PASSWORD = 128;

export function sessionLifetimeSeconds(roles: readonly Role[]): number {
  return isStaff(roles) ? STAFF_SESSION_SECONDS : STUDENT_SESSION_SECONDS;
}

export function minPasswordLength(roles: readonly Role[]): number {
  return isStaff(roles) ? STAFF_MIN_PASSWORD : STUDENT_MIN_PASSWORD;
}

/**
 * Staff sessions are absolute: 12 h from sign-in (session.createdAt), checked on every request.
 * Better Auth's rolling refresh would otherwise extend expiresAt, and a user promoted to staff
 * mid-session would keep a 30-day session. This check is the authority, not expiresAt.
 */
export function isSessionExpired(
  session: { createdAt: Date; expiresAt: Date },
  roles: readonly Role[],
  now: Date = new Date(),
): boolean {
  if (session.expiresAt.getTime() <= now.getTime()) return true;
  return (
    isStaff(roles) && now.getTime() - session.createdAt.getTime() >= STAFF_SESSION_SECONDS * 1000
  );
}
