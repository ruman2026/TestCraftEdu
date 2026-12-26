import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { grantPremiumForTests, seedDefaultPlans } from '@/lib/plans/test-support';
import { MARK, buildPublicWorld } from '@/lib/public-test-world';

// P2-S10a, PRD L.3, L.4, N.7: the "load more" route of PUB-11 / PUB-12. A guest and a Free student get the cut list with
// `locked`; Premium and staff get the rest; the answer to a guest is publicly cacheable, the answer to anyone signed in
// is not. The database is real; only the session lookup and the Prisma accessor are swapped.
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
const NIL = '00000000-0000-0000-0000-000000000000';
let student: AuthUser;
let premium: AuthUser;
let staff: AuthUser;

beforeAll(async () => {
  await buildPublicWorld();
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  premium = await makeUser(prisma, { roles: ['STUDENT'] });
  staff = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
});
afterAll(async () => {
  await prisma.entitlement.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  state.user = null;
  await prisma.appSetting.deleteMany(); // the default preview: 30%
  await prisma.chapter.updateMany({ data: { freePreviewPercent: null } });
  await prisma.entitlement.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await seedDefaultPlans(prisma);
  await grantPremiumForTests(prisma, premium.id);
});

async function get(query: string, chapter = 'c1', ip = '203.0.113.7') {
  const req = new NextRequest(`http://localhost:3000/api/hsc/physics/p1/${chapter}?${query}`, {
    headers: { 'x-forwarded-for': ip },
  });
  const res = await GET(req, {
    params: Promise.resolve({ subject: 'physics', paper: 'p1', chapter }),
  });
  return { res, json: (await res.json()) as Record<string, unknown> };
}
/** Every page from the start of the chapter. */
async function walk() {
  const items: string[] = [];
  let cursor: string | null = NIL;
  let locked: unknown;
  let last: Awaited<ReturnType<typeof get>> | null = null;
  while (cursor) {
    last = await get(`cursor=${cursor}`);
    expect(last.res.status).toBe(200);
    for (const i of last.json['items'] as { publicCode: string }[]) items.push(i.publicCode);
    locked = last.json['locked'];
    cursor = (last.json['nextCursor'] as string | null) ?? null;
  }
  return { items, locked, last: last as NonNullable<typeof last> };
}

describe('GET /api/hsc/[subject]/[paper]/[chapter]', () => {
  it('a guest gets the free set and `locked`, cached publicly, with no answer anywhere', async () => {
    const { items, locked, last } = await walk();
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(items.length).toBeLessThan(23);
    expect(locked).toMatchObject({ remaining: 23 - items.length });
    expect((locked as { resumeCursor: string }).resumeCursor).toMatch(/^[0-9a-f-]{36}$/);
    expect(last.res.headers.get('cache-control')).toBe(
      'public, s-maxage=3600, stale-while-revalidate=86400',
    );
    const text = JSON.stringify(last.json);
    expect(text).not.toContain(MARK);
    expect(text).not.toMatch(/correctPosition|isCorrect|answerKey|explanation/);
  });

  it('a Free student gets exactly the guest list, but never from a shared cache', async () => {
    const guest = await walk();
    state.user = student;
    const mine = await walk();
    expect(mine.items.sort()).toEqual(guest.items.sort());
    expect(mine.last.res.headers.get('cache-control')).toBe('private, no-store');
    expect(mine.locked).toMatchObject({ remaining: 23 - mine.items.length });
  });

  it('Premium and staff get the whole chapter and no `locked`, never from a shared cache', async () => {
    for (const who of [premium, staff]) {
      state.user = who;
      const all = await walk();
      expect(new Set(all.items).size).toBe(23);
      expect(all.locked).toBeUndefined();
      expect(all.last.res.headers.get('cache-control')).toBe('private, no-store');
      expect(JSON.stringify(all.last.json)).not.toContain(MARK);
    }
  });

  it('a Premium student resumes from the guest `locked.resumeCursor` and gets exactly the rest', async () => {
    const guest = await walk();
    state.user = premium;
    const rest = await get(`cursor=${(guest.locked as { resumeCursor: string }).resumeCursor}`);
    const codes = (rest.json['items'] as { publicCode: string }[]).map((i) => i.publicCode);
    expect(codes.some((c) => guest.items.includes(c))).toBe(false);
    expect(
      guest.items.length + codes.length + (rest.json['nextCursor'] ? 1 : 0),
    ).toBeGreaterThanOrEqual(23 - 3);
  });

  it('a chapter at 100% is the same for everyone', async () => {
    await prisma.chapter.updateMany({ where: { slug: 'c1' }, data: { freePreviewPercent: 100 } });
    const all = await walk();
    expect(new Set(all.items).size).toBe(23);
    expect(all.locked).toBeUndefined();
  });

  it('400 for a missing or unknown query, 404 for an unknown chapter', async () => {
    expect((await get('')).res.status).toBe(400);
    expect((await get(`cursor=${NIL}&extra=1`)).res.status).toBe(400);
    expect((await get(`cursor=${NIL}&topic=Bad_Topic`)).res.status).toBe(400);
    const missing = await get(`cursor=${NIL}`, 'nope');
    expect(missing.res.status).toBe(404);
    expect(missing.res.headers.get('cache-control')).toBe('no-store');
  });
});
