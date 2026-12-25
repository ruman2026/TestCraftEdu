import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { buildPublicWorld } from '@/lib/public-test-world';

// PRD C.5, L.4, L.8: the HTTP layer of GET /api/search. The database is real; only the session lookup and the
// Prisma singleton accessor are swapped for the test's own client. Each test uses its own client IP range, because
// the limiters are module-level (one process = one bucket set, as in production).
const state = vi.hoisted(() => ({ user: null as AuthUser | null }));
vi.mock('@/lib/db', async () => {
  const { testPrisma } = await import('@/lib/auth/test-helpers');
  const client = testPrisma();
  return { getPrisma: () => client };
});
vi.mock('@/lib/auth/guards', () => ({
  currentSession: async () => (state.user ? { user: state.user, sessionId: 's' } : null),
}));

Object.assign(process.env, {
  DATABASE_URL: process.env['TEST_DATABASE_URL'],
  BETTER_AUTH_URL: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 's'.repeat(40),
  BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:3000',
  AUDIT_IP_HASH_SECRET: 'h'.repeat(40),
  SUPPORT_CONTACT: 'support@example.com',
});

const { GET } = await import('./route');

beforeAll(async () => {
  await buildPublicWorld();
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(() => {
  state.user = null;
});

async function call(query: string, o: { ip: string; cookie?: string }) {
  const headers = new Headers({ 'x-forwarded-for': o.ip });
  if (o.cookie) headers.set('cookie', o.cookie);
  const res = await GET(new NextRequest(`http://localhost:3000/api/search?${query}`, { headers }));
  const setCookie = res.headers.get('set-cookie');
  const device = setCookie ? /hsc_device=([^;]+)/.exec(setCookie)?.[1] : undefined;
  return { res, json: (await res.json()) as Record<string, unknown>, setCookie, device };
}

const Q = `q=${encodeURIComponent('প্রশ্ন')}`;

describe('GET /api/search', () => {
  it('a guest: 200 with the strict DTO, no total, private no-store, a signed HttpOnly device cookie once', async () => {
    const first = await call(Q, { ip: '198.51.100.10' });
    expect(first.res.status).toBe(200);
    expect(Object.keys(first.json).sort()).toEqual(['items', 'nextCursor', 'total']);
    expect(first.json.total).toBeNull();
    expect(first.res.headers.get('cache-control')).toBe('private, no-store');
    expect(first.setCookie).toMatch(/HttpOnly/i);
    const again = await call(Q, { ip: '198.51.100.10', cookie: `hsc_device=${first.device}` });
    expect(again.res.status).toBe(200);
    expect(again.setCookie).toBeNull();
  });

  it('400 codes: malformed, repeated keys, digits only, too short, needs scope, bad cursor', async () => {
    const ip = '198.51.100.20';
    const code = async (q: string) => {
      const r = await call(q, { ip });
      expect(r.res.status).toBe(400);
      expect(r.res.headers.get('cache-control')).toBe('private, no-store');
      return r.json.code;
    };
    expect(await code('q=ab&foo=1')).toBe('BAD_REQUEST');
    expect(await code('q=ab&q=cd')).toBe('BAD_REQUEST');
    expect(await code('paper=1st-paper')).toBe('BAD_REQUEST');
    expect(await code(`q=${encodeURIComponent('১২৩')}`)).toBe('NO_LETTERS');
    expect(await code('q=a')).toBe('TOO_SHORT');
    expect(await code('q=pH')).toBe('NEEDS_SCOPE');
    expect(await code('')).toBe('NEEDS_QUERY');
    expect(await code(`${Q}&cursor=bm90LWEtY3Vyc29y`)).toBe('BAD_CURSOR');
  });

  it('L.4: the 31st guest search in an hour from one device is 429 with Retry-After (cookie still set)', async () => {
    const ip = '198.51.100.30';
    const first = await call(Q, { ip });
    const cookie = `hsc_device=${first.device}`;
    for (let i = 2; i <= 30; i++) expect((await call(Q, { ip, cookie })).res.status).toBe(200);
    const over = await call(Q, { ip, cookie });
    expect(over.res.status).toBe(429);
    expect(over.json).toEqual({ code: 'RATE_LIMITED' });
    expect(Number(over.res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(over.res.headers.get('cache-control')).toBe('private, no-store');
    // another device on the same network still searches (the device is the guest key)
    const other = await call(Q, { ip });
    expect(other.res.status).toBe(200);
    expect(other.setCookie).toMatch(/hsc_device=/);
  });

  it('signed in: totals on the first page, and the 300/h budget is per user (not the guest 30)', async () => {
    state.user = await makeUser(prisma);
    const ip = '198.51.100.40';
    const first = await call(Q, { ip });
    expect(first.res.status).toBe(200);
    expect(first.json.total).toMatchObject({ capped: false });
    expect(first.setCookie).toBeNull();
    for (let i = 2; i <= 40; i++) expect((await call(Q, { ip })).res.status).toBe(200);
  });
});
