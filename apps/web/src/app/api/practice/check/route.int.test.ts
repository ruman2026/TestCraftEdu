import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { seedDefaultPlans } from '@/lib/plans/test-support';
import { MARK, buildPublicWorld } from '@/lib/public-test-world';

// PRD K.3, K.7, L.2, L.4: the HTTP layer of POST /api/practice/check. The database is real; only the session lookup
// and the Prisma singleton accessor are swapped for the test's own client.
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
});

async function call(body: unknown, o: { cookie?: string; origin?: string | null } = {}) {
  const headers = new Headers({
    'x-forwarded-for': '203.0.113.7',
    'content-type': 'application/json',
  });
  if (o.origin !== null) headers.set('origin', o.origin ?? ORIGIN);
  if (o.cookie) headers.set('cookie', o.cookie);
  const req = new NextRequest('http://localhost:3000/api/practice/check', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const res = await POST(req);
  const setCookie = res.headers.get('set-cookie');
  const device = setCookie ? /hsc_device=([^;]+)/.exec(setCookie)?.[1] : undefined;
  return { res, json: (await res.json()) as Record<string, unknown>, setCookie, device };
}
const ask = (n: number, selectedPosition = 3) => ({
  publicCode: mcqCode(n),
  versionNo: 1,
  selectedPosition,
});

describe('POST /api/practice/check', () => {
  it('a guest: graded, a signed HttpOnly device cookie once, private no-store', async () => {
    const first = await call(ask(1, 2));
    expect(first.res.status).toBe(200);
    expect(first.json).toMatchObject({ isCorrect: false, correctPosition: 3, selectedPosition: 2 });
    expect(first.res.headers.get('cache-control')).toBe('private, no-store');
    expect(first.setCookie).toMatch(/HttpOnly/i);
    expect(first.setCookie).toMatch(/SameSite=lax/i);
    const second = await call(ask(1), { cookie: `hsc_device=${first.device}` });
    expect(second.res.status).toBe(200);
    expect(second.setCookie).toBeNull();
  });

  it('the 11th check of one device is 429 GUEST_LIMIT_REACHED (OV-09), no-store, no answer', async () => {
    const cookie = `hsc_device=${(await call(ask(1))).device}`;
    for (let i = 0; i < 9; i++) expect((await call(ask(1), { cookie })).res.status).toBe(200);
    const over = await call(ask(1), { cookie });
    expect(over.res.status).toBe(429);
    expect(over.json).toEqual({ code: 'GUEST_LIMIT_REACHED' });
    expect(over.res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('signed in: no cookie, the state is recorded', async () => {
    state.user = await makeUser(prisma, { roles: ['STUDENT'] });
    const r = await call(ask(2, 1));
    expect(r.res.status).toBe(200);
    expect(r.setCookie).toBeNull();
    expect(await prisma.userQuestionState.count({ where: { userId: state.user.id } })).toBe(1);
  });

  it('a Free student past the daily number gets 409 PLAN_LIMIT (OV-12): no key, nothing recorded (P2-S10a)', async () => {
    await prisma.entitlement.deleteMany();
    await prisma.planFeatureLimit.deleteMany();
    await prisma.plan.deleteMany();
    await seedDefaultPlans(prisma, { freeLimits: { PRACTICE_CHECKS_PER_DAY: 2 } });
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    state.user = student;
    expect((await call(ask(1))).res.status).toBe(200);
    expect((await call(ask(2))).res.status).toBe(200);
    const over = await call(ask(3));
    expect(over.res.status).toBe(409);
    expect(over.json).toEqual({
      code: 'PLAN_LIMIT',
      featureKey: 'PRACTICE_CHECKS_PER_DAY',
      limit: 2,
      used: 2,
      reason: 'LIMIT_REACHED',
    });
    expect(over.res.headers.get('cache-control')).toBe('private, no-store');
    expect(JSON.stringify(over.json)).not.toMatch(/correctPosition|isCorrect/);
    expect(await prisma.userQuestionState.count({ where: { userId: student.id } })).toBe(2);
    expect((await call(ask(1))).res.status).toBe(200); // a counted question again: free
    await prisma.planFeatureLimit.deleteMany();
    await prisma.plan.deleteMany();
  });

  it('400 for a bad or oversized body and for a CQ, 403 off-origin, 404 for an unknown code', async () => {
    expect((await call('{nope')).res.status).toBe(400);
    expect((await call({ ...ask(1), extra: 1 })).res.status).toBe(400);
    expect((await call({ ...ask(1), selectedPosition: 0 })).res.status).toBe(400);
    expect((await call('x'.repeat(600))).res.status).toBe(400);
    const c = await call({ publicCode: cqCode, versionNo: 1, selectedPosition: 1 });
    expect(c.res.status).toBe(400);
    expect(JSON.stringify(c.json)).not.toContain(MARK);
    expect((await call(ask(1), { origin: null })).res.status).toBe(403);
    expect((await call(ask(1), { origin: 'https://evil.example' })).res.status).toBe(403);
    expect((await call({ ...ask(1), publicCode: 'QZZZZZZ' })).res.status).toBe(404);
  });
});
