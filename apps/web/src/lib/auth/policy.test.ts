import { describe, expect, it } from 'vitest';
import { isSessionExpired, minPasswordLength, sessionLifetimeSeconds } from './policy';

const H = 3600_000;
const t0 = new Date('2026-12-20T00:00:00Z');
const sess = (createdAgoH: number, expiresInH: number, now = t0) => ({
  createdAt: new Date(now.getTime() - createdAgoH * H),
  expiresAt: new Date(now.getTime() + expiresInH * H),
});

describe('session policy (PRD C.1)', () => {
  it('lifetimes: students 30 days, staff 12 hours, multi-role uses the staff policy', () => {
    expect(sessionLifetimeSeconds(['STUDENT'])).toBe(30 * 86400);
    expect(sessionLifetimeSeconds(['STUDENT', 'TEACHER'])).toBe(30 * 86400);
    expect(sessionLifetimeSeconds(['STUDENT', 'CONTENT_EDITOR'])).toBe(12 * 3600);
  });

  it('password minimums: 8 student, 12 staff', () => {
    expect(minPasswordLength(['STUDENT'])).toBe(8);
    expect(minPasswordLength(['STUDENT', 'ADMIN'])).toBe(12);
  });

  it('staff session dies 12 h after sign-in even if the rolling expiresAt was extended', () => {
    expect(isSessionExpired(sess(11.9, 700), ['ADMIN'], t0)).toBe(false);
    expect(isSessionExpired(sess(12, 700), ['ADMIN'], t0)).toBe(true);
    expect(isSessionExpired(sess(13, 700), ['CONTENT_EDITOR'], t0)).toBe(true);
  });

  it('a student session of any age is fine until expiresAt', () => {
    expect(isSessionExpired(sess(500, 200), ['STUDENT'], t0)).toBe(false);
    expect(isSessionExpired(sess(500, -1), ['STUDENT'], t0)).toBe(true);
  });

  it('promotion mid-session applies the staff limit to an already old session', () => {
    expect(isSessionExpired(sess(20, 400), ['STUDENT'], t0)).toBe(false);
    expect(isSessionExpired(sess(20, 400), ['STUDENT', 'CONTENT_EDITOR'], t0)).toBe(true);
  });
});
