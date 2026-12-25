import { uuidv7 } from '@hsc/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { grantPremiumForTests } from '@/lib/plans/test-support';
import { latestPinnedNotice, listNotices, markNoticeRead } from './notices';

// STU-14 / Home notice line (PRD C.11, P2-S7) against real PostgreSQL: audience and window rules, pinned-first order,
// per-user read state that is idempotent, and 401/403/404.

const NOW = new Date('2026-06-15T10:00:00.000Z');
const hour = 3_600_000;
let student: AuthUser;
let year2026: AuthUser;
let teacher: AuthUser;
let admin: AuthUser;
let premium: AuthUser;

beforeAll(async () => {
  await wipe();
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  year2026 = await makeUser(prisma, { roles: ['STUDENT'] });
  await prisma.user.update({ where: { id: year2026.id }, data: { hscYear: 2026 } });
  teacher = await makeUser(prisma, { roles: ['TEACHER'] });
  admin = await makeUser(prisma, { roles: ['ADMIN'] });
  premium = await makeUser(prisma, { roles: ['STUDENT'] });
  // Premium from a day before NOW for 30 days (P2-S8a: the PREMIUM audience follows the effective plan).
  await grantPremiumForTests(prisma, premium.id, {
    startsAt: new Date(NOW.getTime() - 24 * hour),
    endsAt: new Date(NOW.getTime() + 30 * 24 * hour),
  });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.noticeRead.deleteMany();
  await prisma.notice.deleteMany();
});

type Over = Partial<{
  title: string;
  audience: 'ALL' | 'STUDENTS' | 'TEACHERS' | 'PREMIUM' | 'HSC_YEAR';
  audienceHscYear: number | null;
  startsAt: Date;
  endsAt: Date | null;
  isPinned: boolean;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
}>;
async function notice(over: Over = {}) {
  return prisma.notice.create({
    data: {
      id: uuidv7(),
      title: over.title ?? 'নোটিশ',
      body: 'বিস্তারিত',
      audience: over.audience ?? 'ALL',
      audienceHscYear: over.audienceHscYear ?? null,
      startsAt: over.startsAt ?? new Date(NOW.getTime() - hour),
      endsAt: over.endsAt ?? null,
      isPinned: over.isPinned ?? false,
      status: over.status ?? 'PUBLISHED',
      createdById: admin.id,
    },
  });
}
const titles = async (u: AuthUser) => {
  const out = await listNotices(prisma, u, NOW);
  if (out.status !== 200) throw new Error(`list ${out.status}`);
  return out.body.items.map((i) => i.title);
};

describe('who sees what (C.11)', () => {
  it('shows ALL and STUDENTS to a student, TEACHERS to a teacher, HSC_YEAR only to that year', async () => {
    await notice({ title: 'all', audience: 'ALL' });
    await notice({ title: 'students', audience: 'STUDENTS' });
    await notice({ title: 'teachers', audience: 'TEACHERS' });
    await notice({ title: 'y2026', audience: 'HSC_YEAR', audienceHscYear: 2026 });
    await notice({ title: 'premium', audience: 'PREMIUM' });
    expect((await titles(student)).sort()).toEqual(['all', 'students']);
    expect((await titles(year2026)).sort()).toEqual(['all', 'students', 'y2026']);
    expect((await titles(teacher)).sort()).toEqual(['all', 'teachers']);
  });

  it('a PREMIUM notice reaches a student whose effective plan is Premium, and stops when the plan ends (P2-S8a)', async () => {
    await notice({ title: 'premium', audience: 'PREMIUM' });
    await notice({ title: 'all' });
    expect((await titles(premium)).sort()).toEqual(['all', 'premium']);
    expect((await titles(student)).sort()).toEqual(['all']);
    const after = new Date(NOW.getTime() + 31 * 24 * hour); // the entitlement has ended
    const r = await listNotices(prisma, premium, after);
    expect(r.status === 200 && r.body.items.map((i) => i.title)).toEqual(['all']);
    expect(
      (
        await markNoticeRead(
          prisma,
          student,
          (await prisma.notice.findFirstOrThrow({ where: { title: 'premium' } })).id,
          NOW,
        )
      ).status,
    ).toBe(404);
  });

  it('hides drafts, archived, not-yet-started and expired notices', async () => {
    await notice({ title: 'live' });
    await notice({ title: 'draft', status: 'DRAFT' });
    await notice({ title: 'archived', status: 'ARCHIVED' });
    await notice({ title: 'future', startsAt: new Date(NOW.getTime() + hour) });
    await notice({
      title: 'expired',
      startsAt: new Date(NOW.getTime() - 2 * hour),
      endsAt: new Date(NOW.getTime() - hour),
    });
    await notice({ title: 'ends-later', endsAt: new Date(NOW.getTime() + hour) });
    expect((await titles(student)).sort()).toEqual(['ends-later', 'live']);
  });

  it('orders pinned first, then newest', async () => {
    await notice({ title: 'old', startsAt: new Date(NOW.getTime() - 5 * hour) });
    await notice({ title: 'new', startsAt: new Date(NOW.getTime() - hour) });
    await notice({
      title: 'pinned-old',
      isPinned: true,
      startsAt: new Date(NOW.getTime() - 9 * hour),
    });
    expect(await titles(student)).toEqual(['pinned-old', 'new', 'old']);
  });

  it('the Home line is the newest active pinned notice, and none when expired', async () => {
    await notice({ title: 'unpinned' });
    expect(await latestPinnedNotice(prisma, student, NOW)).toBeNull();
    const a = await notice({
      title: 'older',
      isPinned: true,
      startsAt: new Date(NOW.getTime() - 4 * hour),
    });
    const b = await notice({
      title: 'newer',
      isPinned: true,
      startsAt: new Date(NOW.getTime() - 2 * hour),
    });
    expect(await latestPinnedNotice(prisma, student, NOW)).toMatchObject({
      id: b.id,
      unread: true,
    });
    await prisma.notice.update({ where: { id: b.id }, data: { status: 'ARCHIVED' } });
    expect(await latestPinnedNotice(prisma, student, NOW)).toMatchObject({ id: a.id });
    await prisma.notice.update({
      where: { id: a.id },
      data: { endsAt: new Date(NOW.getTime() - 1) },
    });
    expect(await latestPinnedNotice(prisma, student, NOW)).toBeNull();
  });

  it('an empty list is an honest empty list', async () => {
    const out = await listNotices(prisma, student, NOW);
    expect(out).toMatchObject({ status: 200, body: { items: [], unread: 0 } });
  });
});

describe('read state (per user, idempotent)', () => {
  it('marks read once, keeps the first readAt, and only for that user', async () => {
    const n = await notice();
    const t1 = new Date(NOW.getTime());
    const t2 = new Date(NOW.getTime() + 5000);
    expect((await markNoticeRead(prisma, student, n.id, t1)).status).toBe(200);
    expect((await markNoticeRead(prisma, student, n.id, t2)).status).toBe(200);
    const rows = await prisma.noticeRead.findMany({ where: { noticeId: n.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.readAt.toISOString()).toBe(t1.toISOString());

    const mine = await listNotices(prisma, student, NOW);
    expect(mine).toMatchObject({ body: { unread: 0, items: [{ unread: false }] } });
    const theirs = await listNotices(prisma, year2026, NOW);
    expect(theirs).toMatchObject({ body: { unread: 1, items: [{ unread: true }] } });
  });

  it('concurrent first reads leave exactly one row and all answer 200', async () => {
    const n = await notice();
    const all = await Promise.all(
      Array.from({ length: 6 }, () => markNoticeRead(prisma, student, n.id, NOW)),
    );
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect(await prisma.noticeRead.count({ where: { noticeId: n.id } })).toBe(1);
  });

  it('a notice the user cannot see is 404, and writes nothing', async () => {
    const t = await notice({ audience: 'TEACHERS' });
    const d = await notice({ status: 'DRAFT' });
    const e = await notice({
      endsAt: new Date(NOW.getTime() - 1),
      startsAt: new Date(NOW.getTime() - hour),
    });
    for (const n of [t, d, e])
      expect((await markNoticeRead(prisma, student, n.id, NOW)).status).toBe(404);
    expect((await markNoticeRead(prisma, student, uuidv7(), NOW)).status).toBe(404);
    expect(await prisma.noticeRead.count()).toBe(0);
  });
});

describe('authorization', () => {
  it('a guest is 401', async () => {
    const n = await notice();
    expect((await listNotices(prisma, null, NOW)).status).toBe(401);
    expect((await markNoticeRead(prisma, null, n.id, NOW)).status).toBe(401);
  });

  it('a suspended user is treated as signed out (401); 403 is unreachable for practice.use', async () => {
    const n = await notice();
    const s: AuthUser = { ...student, status: 'SUSPENDED' };
    expect((await listNotices(prisma, s, NOW)).status).toBe(401);
    expect((await markNoticeRead(prisma, s, n.id, NOW)).status).toBe(401);
  });
});

describe('table rules (0015)', () => {
  it('an HSC_YEAR notice needs a year and no other audience may carry one', async () => {
    await expect(notice({ audience: 'HSC_YEAR', audienceHscYear: null })).rejects.toThrow();
    await expect(notice({ audience: 'ALL', audienceHscYear: 2026 })).rejects.toThrow();
  });

  it('the window must run forwards', async () => {
    await expect(
      notice({ startsAt: new Date(NOW.getTime()), endsAt: new Date(NOW.getTime() - hour) }),
    ).rejects.toThrow();
  });
});
