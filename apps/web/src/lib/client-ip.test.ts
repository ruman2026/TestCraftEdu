import { describe, expect, it } from 'vitest';
import { clientIp, ipRangeKey } from './client-ip';

describe('clientIp', () => {
  it('takes the first X-Forwarded-For value and rejects junk', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }))).toBe(
      '203.0.113.9',
    );
    expect(clientIp(new Headers({ 'x-forwarded-for': 'not-an-ip' }))).toBeNull();
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe('ipRangeKey (PRD L.4: /24 and /56)', () => {
  it('IPv4: same /24 collides, different /24 differs', () => {
    expect(ipRangeKey('203.0.113.9')).toBe(ipRangeKey('203.0.113.200'));
    expect(ipRangeKey('203.0.113.9')).not.toBe(ipRangeKey('203.0.114.9'));
  });
  it('IPv6: same /56 collides, different /56 differs', () => {
    expect(ipRangeKey('2001:db8:abcd:1200::1')).toBe(ipRangeKey('2001:db8:abcd:12ff:ffff::9'));
    expect(ipRangeKey('2001:db8:abcd:1200::1')).not.toBe(ipRangeKey('2001:db8:abcd:1300::1'));
    expect(ipRangeKey('2001:db8:abcd:1200::1')).not.toBe(ipRangeKey('2001:db8:abce:1200::1'));
  });
  it('IPv4-mapped IPv6 is the same range as the IPv4 address', () => {
    expect(ipRangeKey('::ffff:203.0.113.9')).toBe(ipRangeKey('203.0.113.77'));
  });
});
