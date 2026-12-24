import { describe, expect, it } from 'vitest';
import {
  dhakaDay,
  ipRangeScopeKey,
  resolveGuestIdentity,
  signDeviceId,
  verifyDeviceCookie,
} from './guest-limits';

const SECRET = 'k'.repeat(40);

describe('dhakaDay (Asia/Dhaka, UTC+6, no DST)', () => {
  it('flips at 18:00 UTC', () => {
    expect(dhakaDay(new Date('2026-03-10T17:59:59Z')).toISOString()).toBe(
      '2026-03-10T00:00:00.000Z',
    );
    expect(dhakaDay(new Date('2026-03-10T18:00:00Z')).toISOString()).toBe(
      '2026-03-11T00:00:00.000Z',
    );
    expect(dhakaDay(new Date('2026-12-31T18:30:00Z')).toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });
});

describe('signed device cookie', () => {
  const id = '0192f7a0-0000-7000-8000-000000000001';
  it('round-trips and rejects tampering, another secret and malformed values', () => {
    const v = signDeviceId(SECRET, id);
    expect(verifyDeviceCookie(SECRET, v)).toBe(id);
    expect(verifyDeviceCookie('z'.repeat(40), v)).toBeNull();
    expect(verifyDeviceCookie(SECRET, `${v}0`)).toBeNull();
    expect(
      verifyDeviceCookie(SECRET, v.replace(id, '0192f7a0-0000-7000-8000-000000000002')),
    ).toBeNull();
    for (const bad of [undefined, '', 'x', '.', `${id}.`, `not-a-uuid.${v.split('.')[1]}`])
      expect(verifyDeviceCookie(SECRET, bad)).toBeNull();
  });

  it('mints a new device only when there is no valid cookie', () => {
    const a = resolveGuestIdentity(SECRET, undefined);
    expect(a.newCookieValue).not.toBeNull();
    expect(resolveGuestIdentity(SECRET, a.newCookieValue ?? undefined)).toEqual({
      deviceId: a.deviceId,
      newCookieValue: null,
    });
  });
});

describe('ipRangeScopeKey', () => {
  it('is one key per /24 (IPv4) or /56 (IPv6), is not the raw range, and shares one bucket when the IP is unknown', () => {
    expect(ipRangeScopeKey(SECRET, '203.0.113.7')).toBe(ipRangeScopeKey(SECRET, '203.0.113.250'));
    expect(ipRangeScopeKey(SECRET, '203.0.113.7')).not.toBe(ipRangeScopeKey(SECRET, '203.0.114.7'));
    expect(ipRangeScopeKey(SECRET, '2001:db8:1:ab00::1')).toBe(
      ipRangeScopeKey(SECRET, '2001:db8:1:abff::9'),
    );
    expect(ipRangeScopeKey(SECRET, '2001:db8:1:ab00::1')).not.toBe(
      ipRangeScopeKey(SECRET, '2001:db8:1:ac00::1'),
    );
    expect(ipRangeScopeKey(SECRET, '203.0.113.7')).not.toContain('203');
    expect(ipRangeScopeKey(SECRET, null)).toBe(ipRangeScopeKey(SECRET, null));
  });
});
