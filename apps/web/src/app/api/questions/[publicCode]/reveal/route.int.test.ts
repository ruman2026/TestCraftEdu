import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { grantPremiumForTests } from '@/lib/plans/test-support';
import { MARK, buildPublicWorld, openChapters } from '@/lib/public-test-world';

// PRD K.3, K.7, N.4 #14: the HTTP layer. The database is real; only the session lookup and the Prisma
// singleton accessor are swapped for the test's own client.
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

const { POST } = await import('./route');
const ORIGIN = 'http://localhost:3000';
let mcqCode: (n: number) => string;
let cqCode: string;

beforeAll(async () => {
  ({ mcqCode, cqCode } = await buildPublicWorld());
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  state.user = null;
  await prisma.guestRevealCounter.deleteMany();
  await prisma.appSetting.deleteMany();
  await openChapters();
});

interface CallOpts {
  cookie?: string;
  origin?: string | null;
  body?: string;
  ip?: string;
}
async function call(code: string, o: CallOpts = {}) {
  const headers = new Headers({ 'x-forwarded-for': o.ip ?? '203.0.113.7' });
  if (o.origin !== null) headers.set('origin', o.origin ?? ORIGIN);
  if (o.cookie) headers.set('cookie', o.cookie);
  const req = new NextRequest(`http://localhost:3000/api/questions/${code}/reveal`, {
    method: 'POST',
    headers,
    ...(o.body === undefined ? {} : { body: o.body }),
  });
  const res = await POST(req, { params: Promise.resolve({ publicCode: code }) });
  const setCookie = res.headers.get('set-cookie');
  const device = setCookie ? /hsc_device=([^;]+)/.exec(setCookie)?.[1] : undefined;
  return { res, json: (await res.json()) as Record<string, unknown>, setCookie, device };
}

describe('POST /api/questions/[publicCode]/reveal', () => {
  it('answers a guest, sets a signed HttpOnly device cookie once, and never caches', async () => {
    const first = await call(mcqCode(2));
    expect(first.res.status).toBe(200);
    expect(first.json['correctPosition']).toBe(3);
    expect(first.res.headers.get('cache-control')).toBe('private, no-store');
    expect(first.setCookie).toMatch(/HttpOnly/i);
    expect(first.setCookie).toMatch(/SameSite=lax/i);
    expect(first.setCookie).toMatch(/Max-Age=31536000/);
    expect(first.device).toBeTruthy();
    const second = await call(mcqCode(2), { cookie: `hsc_device=${first.device}` });
    expect(second.res.status).toBe(200);
    expect(second.setCookie).toBeNull(); // a valid cookie is kept, not re-issued
  });

  it('returns 429 GUEST_LIMIT_REACHED on the 11th reveal of the same device, with no-store', async () => {
    const cookie = `hsc_device=${(await call(mcqCode(1))).device}`; // 1st reveal
    for (let i = 0; i < 9; i++) expect((await call(mcqCode(1), { cookie })).res.status).toBe(200);
    const over = await call(mcqCode(1), { cookie });
    expect(over.res.status).toBe(429);
    expect(over.json).toEqual({ code: 'GUEST_LIMIT_REACHED' });
    expect(over.res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('treats a forged or tampered cookie as no cookie (fresh device, new cookie)', async () => {
    const real = (await call(mcqCode(1))).device as string;
    for (const bad of [
      `${real}x`,
      real.split('.')[0] as string,
      `${crypto.randomUUID()}.${real.split('.')[1]}`,
      'junk',
    ]) {
      const r = await call(mcqCode(1), { cookie: `hsc_device=${bad}` });
      expect(r.res.status).toBe(200);
      expect(r.device).toBeTruthy();
      expect(r.device).not.toBe(bad);
    }
  });

  it('with cookies disabled, only the IP-range ceiling stops a guest', async () => {
    await prisma.appSetting.create({ data: { key: 'guestRevealsPerIpRangePerDay', value: 12 } });
    for (let i = 0; i < 12; i++) expect((await call(mcqCode(1))).res.status, `#${i + 1}`).toBe(200); // never sends a cookie back
    expect((await call(mcqCode(1))).res.status).toBe(429);
    expect((await call(mcqCode(1), { ip: '198.51.100.9' })).res.status).toBe(200); // another /24
    expect((await call(mcqCode(1), { ip: '203.0.113.200' })).res.status).toBe(429); // same /24
  });

  it('a CQ in a chapter with a free preview below 100% is 403 PLAN_LIMIT for a guest and a Free student; Premium gets the answers (P2-S10a)', async () => {
    await prisma.appSetting.deleteMany(); // the default preview: 30%
    const paywall = {
      code: 'PLAN_LIMIT',
      featureKey: 'CQ_ANSWER_VIEW',
      limit: null,
      used: 0,
      reason: 'NOT_INCLUDED',
    };
    const g = await call(cqCode);
    expect(g.res.status).toBe(403);
    expect(g.json).toEqual(paywall);
    expect(g.res.headers.get('cache-control')).toBe('private, no-store');
    expect(JSON.stringify(g.json)).not.toContain(MARK);
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    state.user = student;
    const s = await call(cqCode);
    expect([s.res.status, s.json]).toEqual([403, paywall]);
    await grantPremiumForTests(prisma, student.id);
    const p = await call(cqCode);
    expect(p.res.status).toBe(200);
    expect(JSON.stringify(p.json)).toContain(`${MARK}CQ-KA`);
    await prisma.entitlement.deleteMany({ where: { userId: student.id } });
  });

  it('401 LOGIN_REQUIRED for a guest asking for a CQ; a signed-in user gets the answers', async () => {
    const g = await call(cqCode);
    expect(g.res.status).toBe(401);
    expect(g.json).toEqual({ code: 'LOGIN_REQUIRED' });
    expect(JSON.stringify(g.json)).not.toContain(MARK);
    state.user = await makeUser(prisma, { roles: ['STUDENT'] });
    const u = await call(cqCode);
    expect(u.res.status).toBe(200);
    expect(JSON.stringify(u.json)).toContain(`${MARK}CQ-KA`);
    expect(u.setCookie).toBeNull();
  });

  it('404 for an unknown code and a malformed code; 400 for a bad body; 403 without a same-origin Origin', async () => {
    expect((await call('QZZZZZZ')).res.status).toBe(404);
    expect((await call('not-a-code')).res.status).toBe(404);
    expect((await call(mcqCode(1), { body: '{"x":1}' })).res.status).toBe(400);
    expect((await call(mcqCode(1), { body: '{nope' })).res.status).toBe(400);
    expect((await call(mcqCode(1), { body: '{}' })).res.status).toBe(200);
    expect((await call(mcqCode(1), { origin: null })).res.status).toBe(403);
    expect((await call(mcqCode(1), { origin: 'https://evil.example' })).res.status).toBe(403);
  });
});
