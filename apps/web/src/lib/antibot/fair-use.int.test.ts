import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { noteQuestionViews, resetFairUseState } from './fair-use';
import { clearThrottle, isThrottled, throttleCostFor } from './scraper';

// P2-S10a, PRD L.4 "Scraping signals": an account over the daily distinct-question cap, or walking the code space, is
// logged once a day (`SCRAPER_FLAGGED`) and throttled to 10% of its rate. Nothing else changes for the student.
const prisma = testPrisma();
const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const code = (n: number) => {
  let s = '';
  for (let i = 0; i < 6; i++) {
    s = A[n % 32] + s;
    n = Math.floor(n / 32);
  }
  return `Q${s}`;
};
/** `count` codes far apart in the code space (a person browsing never meets two neighbours). */
const spread = (count: number, from = 1) =>
  Array.from({ length: count }, (_, i) => code((from + i) * 1_000_003));
const flags = (userId: string) =>
  prisma.auditLog.findMany({ where: { action: 'SCRAPER_FLAGGED', entityId: userId } });

beforeEach(async () => {
  await prisma.appSetting.deleteMany();
  resetFairUseState();
});
afterAll(async () => {
  await prisma.appSetting.deleteMany();
  await wipeUsers(prisma);
  await prisma.$disconnect();
});

describe('daily distinct-question cap', () => {
  it('flags once, with the numbers, and throttles; the cap is the admin setting (min 50)', async () => {
    await prisma.appSetting.create({ data: { key: 'dailyDistinctQuestionCap', value: 50 } });
    const u = await makeUser(prisma, { roles: ['STUDENT'] });
    await noteQuestionViews(prisma, u, spread(50));
    expect(await flags(u.id)).toHaveLength(0);
    expect(throttleCostFor(u.id)).toBe(1);
    await noteQuestionViews(prisma, u, spread(1, 1000));
    const rows = await flags(u.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorId: null,
      entityType: 'User',
      after: { reason: 'DAILY_DISTINCT_CAP', cap: 50 },
    });
    expect(isThrottled(u.id)).toBe(true);
    expect(throttleCostFor(u.id)).toBe(10);
    // more of the same day is one flag, not one per call
    await noteQuestionViews(prisma, u, spread(30, 2000));
    expect(await flags(u.id)).toHaveLength(1);
    clearThrottle(u.id);
  });

  it('the registry default (800) applies with no setting; the same question again is not "another" question', async () => {
    const u = await makeUser(prisma, { roles: ['STUDENT'] });
    for (let i = 0; i < 40; i++) await noteQuestionViews(prisma, u, spread(50));
    expect(await flags(u.id)).toHaveLength(0);
    await noteQuestionViews(prisma, u, spread(801, 5000));
    expect(await flags(u.id)).toHaveLength(1);
    clearThrottle(u.id);
  });

  it('staff and guests are never counted', async () => {
    await prisma.appSetting.create({ data: { key: 'dailyDistinctQuestionCap', value: 50 } });
    const staff = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
    await noteQuestionViews(prisma, staff, spread(200, 9000));
    expect(await flags(staff.id)).toHaveLength(0);
    expect(isThrottled(staff.id)).toBe(false);
    await expect(noteQuestionViews(prisma, null, spread(200))).resolves.toBeUndefined();
  });
});

describe('sequential publicCode walk', () => {
  it('eight codes in a row a few steps apart are a walk: one flag, SEQUENTIAL_WALK, throttled', async () => {
    const u = await makeUser(prisma, { roles: ['STUDENT'] });
    const base = 777_777;
    await noteQuestionViews(
      prisma,
      u,
      Array.from({ length: 12 }, (_, i) => code(base + i * 3)),
    );
    const rows = await flags(u.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.after).toMatchObject({ reason: 'SEQUENTIAL_WALK' });
    expect(isThrottled(u.id)).toBe(true);
    clearThrottle(u.id);
  });

  it('ordinary lists (random codes) never trip it', async () => {
    const u = await makeUser(prisma, { roles: ['STUDENT'] });
    for (let page = 0; page < 20; page++)
      await noteQuestionViews(prisma, u, spread(20, page * 20 + 1));
    expect(await flags(u.id)).toHaveLength(0);
  });
});

describe('failure is silent', () => {
  it('a database error never reaches the caller', async () => {
    const u = await makeUser(prisma, { roles: ['STUDENT'] });
    const broken = { appSetting: { findUnique: () => Promise.reject(new Error('down')) } } as never;
    await expect(noteQuestionViews(broken, u, spread(5))).resolves.toBeUndefined();
  });
});
