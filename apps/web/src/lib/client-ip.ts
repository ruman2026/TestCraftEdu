import { isIP } from 'node:net';

/**
 * Client IP from X-Forwarded-For. The reverse proxy SETS this header from the Cloudflare connection
 * (it overwrites, never appends) and the origin only accepts the proxy, so it is trusted here and
 * nowhere else (PRD L.5, DEPLOYMENT §2.2). Returns null when absent or malformed.
 */
export function clientIp(headers: Headers): string | null {
  const first = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return first && isIP(first) ? first : null;
}

function expandIpv6(ip: string): bigint {
  let s = ip.split('%')[0] ?? ip;
  // Embedded IPv4 tail (::ffff:1.2.3.4) -> two hex groups.
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number) as [number, number, number, number];
    s = s.slice(0, v4.index) + ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16);
  }
  const [head = '', tail = ''] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = s.includes('::')
    ? [...h, ...Array<string>(8 - h.length - t.length).fill('0'), ...t]
    : h;
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g || '0', 16)), 0n);
}

/**
 * Rate-limit identity for an address: IPv4 /24, IPv6 /56 (PRD L.4), because mobile carriers share
 * IPs (CGNAT). IPv4-mapped IPv6 is treated as IPv4.
 */
export function ipRangeKey(ip: string): string {
  if (isIP(ip) === 4) return `v4:${ip.split('.').slice(0, 3).join('.')}.0/24`;
  const n = expandIpv6(ip);
  if (n >> 32n === 0xffffn) {
    const v4 = Number(n & 0xffffffffn);
    return `v4:${(v4 >>> 24) & 255}.${(v4 >>> 16) & 255}.${(v4 >>> 8) & 255}.0/24`;
  }
  const top56 = n >> 72n; // 128 - 56
  return `v6:${top56.toString(16).padStart(14, '0')}/56`;
}
