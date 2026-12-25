import { describe, expect, it } from 'vitest';
import { REPORTS_PER_HOUR_GUEST, REPORTS_PER_HOUR_SIGNED_IN, createReportLimits } from './limits';
import { decodeCursor, encodeCursor } from './mine';

// PRD L.4 "Report": 20/h signed in, 3/h guests (device and IP range).
describe('report limits', () => {
  it('uses the PRD numbers', () => {
    expect([REPORTS_PER_HOUR_SIGNED_IN, REPORTS_PER_HOUR_GUEST]).toEqual([20, 3]);
  });

  it('signed-in: 20 allowed then blocked with a retry time, per account, refilling over the hour', () => {
    const clock = { t: 0 };
    const l = createReportLimits(() => clock.t);
    for (let i = 0; i < 20; i++) expect(l.user('a').allowed).toBe(true);
    const blocked = l.user('a');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(l.user('b').allowed).toBe(true);
    clock.t += 3 * 60 * 1000; // one token refills every 3 minutes
    expect(l.user('a').allowed).toBe(true);
  });

  it('guest: 3 per device and 3 per IP range; a refusal consumes nothing', () => {
    const l = createReportLimits(() => 0);
    for (let i = 0; i < 3; i++) expect(l.guest('dev-1', 'ip-1').allowed).toBe(true);
    expect(l.guest('dev-1', 'ip-2').allowed).toBe(false);
    expect(l.guest('dev-2', 'ip-2').allowed).toBe(true); // ip-2 was not charged by the refused call
    for (let i = 0; i < 2; i++) expect(l.guest(`dev-x${i}`, 'ip-3').allowed).toBe(true);
    expect(l.guest('dev-y', 'ip-3').allowed).toBe(true);
    expect(l.guest('dev-z', 'ip-3').allowed).toBe(false);
  });
});

describe('My reports cursor', () => {
  it('round-trips and rejects junk', () => {
    const at = new Date('2026-03-12T09:00:00.000Z');
    const id = '0190a000-0000-7000-8000-000000000c01';
    expect(decodeCursor(encodeCursor(at, id))).toEqual({ createdAt: at, id });
    for (const bad of [undefined, '', 'x', Buffer.from('nope|nope').toString('base64url')])
      expect(decodeCursor(bad)).toBeNull();
  });
});
