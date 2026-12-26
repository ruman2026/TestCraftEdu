import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { seedDefaultPlans } from '@/lib/plans/test-support';
import { checkPracticeAnswer, type PracticeCaller } from '@/lib/practice/check';
import { buildPracticeSession } from '@/lib/practice/session';
import { BLOCK, buildPublicWorld, openChapters } from '@/lib/public-test-world';
import { searchQuestions } from '@/lib/search/search';
import { requestAccountDeletion, updateSettings } from './account';
import { addBookmark, listBookmarks, removeBookmark } from './bookmarks';
import { loadHomeStrips } from './home';
import { listMistakes, setMistakeActive } from './mistakes';
import { loadQuestionStatuses } from './status';

// PRD C.6, C.7, C.10, C.1, D.10, K.7, N.7 (P2-S4): bookmarks, My Mistakes, status, goal and streak, settings and the
// account-deletion request against real PostgreSQL. The public world has 22 public MCQs (1..21, 25; 19..21 one passage
// block), one CQ, a draft (22), a sample (23) and an exam-only question (24), all in physics / p1 / c1.

let mcqCode: (n: number) => string;
let cqCode: string;
let student: AuthUser;
let other: AuthUser;

beforeAll(async () => {
  ({ mcqCode, cqCode } = await buildPublicWorld());
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  other = await makeUser(prisma, { roles: ['STUDENT'] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.appSetting.deleteMany();
  await openChapters();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.bookmark.deleteMany();
  await prisma.mistakeEntry.deleteMany();
  await prisma.userQuestionState.deleteMany();
  await prisma.dailyActivity.deleteMany();
  await prisma.user.updateMany({
    where: { id: { in: [student.id, other.id] } },
    data: { dailyGoal: 30, deleteRequestedAt: null },
  });
});

const asUser = (user: AuthUser): PracticeCaller => ({ user, guest: null, ipScopeKey: 'ip-a' });
const answer = (n: number, selectedPosition: number, at?: Date, user = student) =>
  checkPracticeAnswer(
    prisma,
    { publicCode: mcqCode(n), versionNo: 1, selectedPosition },
    asUser(user),
    at,
  );
/** The Free plan's BOOKMARK_MAX is the single source of the limit (PRD I.2): seed the plans with it set to n. */
const limit = async (n: number) => {
  await seedDefaultPlans(prisma, { freeLimits: { BOOKMARK_MAX: n } });
};
const rowsOf = (userId: string) => prisma.bookmark.count({ where: { userId } });

describe('bookmarks (C.6, D.10)', () => {
  it('bookmarking twice keeps one row and answers 200 both times', async () => {
    const a = await addBookmark(prisma, student, mcqCode(1));
    const b = await addBookmark(prisma, student, mcqCode(1));
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await rowsOf(student.id)).toBe(1);
    if (b.status === 200) expect(b.body).toMatchObject({ bookmarked: true, count: 1, limit: 200 });
  });

  it('removing is idempotent and always allowed', async () => {
    await addBookmark(prisma, student, mcqCode(1));
    const a = await removeBookmark(prisma, student, mcqCode(1));
    const b = await removeBookmark(prisma, student, mcqCode(1));
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await rowsOf(student.id)).toBe(0);
  });

  it('the Free limit blocks a NEW bookmark with 409 but an existing one stays 200; removing makes room', async () => {
    await limit(3);
    for (const n of [1, 2, 3])
      expect((await addBookmark(prisma, student, mcqCode(n))).status).toBe(200);
    const over = await addBookmark(prisma, student, mcqCode(4));
    expect(over).toMatchObject({
      status: 409,
      code: 'PLAN_LIMIT',
      body: { featureKey: 'BOOKMARK_MAX', limit: 3, used: 3, reason: 'LIMIT_REACHED' },
    });
    expect((await addBookmark(prisma, student, mcqCode(2))).status).toBe(200); // already saved, at the limit
    expect(await rowsOf(student.id)).toBe(3);
    await removeBookmark(prisma, student, mcqCode(1));
    expect((await addBookmark(prisma, student, mcqCode(4))).status).toBe(200);
  });

  it('a downgrade keeps every bookmark visible and blocks only new ones', async () => {
    for (const n of [1, 2, 3, 4]) await addBookmark(prisma, student, mcqCode(n));
    await limit(2); // limit lowered below what the student already has
    const list = await listBookmarks(prisma, student, {});
    expect(list.status).toBe(200);
    if (list.status === 200) {
      expect(list.body.items).toHaveLength(4);
      expect(list.body).toMatchObject({ count: 4, limit: 2 });
    }
    expect((await addBookmark(prisma, student, mcqCode(5))).status).toBe(409);
    expect(await rowsOf(student.id)).toBe(4); // nothing deleted
  });

  it('two tabs at the limit never overshoot it (row lock)', async () => {
    await limit(2);
    const results = await Promise.all(
      [1, 2, 3, 4, 5, 6].map((n) => addBookmark(prisma, student, mcqCode(n))),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(2);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
    expect(await rowsOf(student.id)).toBe(2);
  });

  it('a draft, a sample, an exam-only or an unknown question is 404; a guest is 401', async () => {
    for (const n of [22, 23, 24])
      expect((await addBookmark(prisma, student, mcqCode(n))).status).toBe(404);
    expect((await addBookmark(prisma, student, 'HSC-NOPE-0000')).status).toBe(404);
    expect(await addBookmark(prisma, null, mcqCode(1))).toMatchObject({ status: 401 });
    expect(await removeBookmark(prisma, null, mcqCode(1))).toMatchObject({ status: 401 });
    expect(await listBookmarks(prisma, null, {})).toMatchObject({ status: 401 });
  });

  it("one student's bookmark never shows up for another", async () => {
    await addBookmark(prisma, student, mcqCode(1));
    const theirs = await listBookmarks(prisma, other, {});
    expect(theirs.status === 200 && theirs.body.items).toEqual([]);
    expect(await rowsOf(other.id)).toBe(0);
  });

  it('lists newest first with a keyset cursor, a subject filter and the count', async () => {
    for (let n = 1; n <= 23; n++) {
      if (n >= 22) continue;
      await addBookmark(prisma, student, mcqCode(n));
    }
    const first = await listBookmarks(prisma, student, {});
    if (first.status !== 200) throw new Error('unexpected');
    expect(first.body.items).toHaveLength(20);
    expect(first.body.count).toBe(21);
    expect(first.body.items[0]?.publicCode).toBe(mcqCode(21));
    expect(first.body.nextCursor).not.toBeNull();
    const second = await listBookmarks(prisma, student, {
      cursor: first.body.nextCursor as string,
    });
    if (second.status !== 200) throw new Error('unexpected');
    expect(second.body.items.map((i) => i.publicCode)).toEqual([mcqCode(1)]);
    expect(second.body.nextCursor).toBeNull();
    // physics subject chip and filter
    expect(first.body.subjects.map((s) => s.slug)).toEqual(['physics']);
    const physics = await listBookmarks(prisma, student, { subject: 'physics' });
    expect(physics.status === 200 && physics.body.count).toBe(21);
    const none = await listBookmarks(prisma, student, { subject: 'no-such-subject' });
    expect(none.status === 200 && none.body.items).toEqual([]);
    expect(await listBookmarks(prisma, student, { cursor: 'not-a-cursor' })).toMatchObject({
      status: 400,
    });
  });

  it('a bookmarked question that turns exam-only drops out of the list but the row stays', async () => {
    await addBookmark(prisma, student, mcqCode(5));
    const id = (await prisma.question.findUniqueOrThrow({ where: { publicCode: mcqCode(5) } })).id;
    await prisma.question.update({ where: { id }, data: { examOnly: true } });
    try {
      const list = await listBookmarks(prisma, student, {});
      expect(list.status === 200 && list.body.items).toEqual([]);
      expect(await rowsOf(student.id)).toBe(1);
    } finally {
      await prisma.question.update({ where: { id }, data: { examOnly: false } });
    }
  });
});

describe('search: the bookmarked filter (C.5, OV-08)', () => {
  const found = async (user: AuthUser | null, my?: 'bookmarked') => {
    const r = await searchQuestions(
      prisma,
      { subject: 'physics', chapter: 'c1', paper: 'p1', ...(my ? { my } : {}) },
      user,
    );
    if (r.status !== 200) throw new Error(`unexpected ${r.status}`);
    return r.body.items.map((i) => i.publicCode);
  };

  it('signed in: only my bookmarks; a guest has the filter ignored', async () => {
    await addBookmark(prisma, student, mcqCode(3));
    await addBookmark(prisma, student, mcqCode(7));
    expect((await found(student, 'bookmarked')).sort()).toEqual([mcqCode(3), mcqCode(7)].sort());
    expect(await found(other, 'bookmarked')).toEqual([]);
    expect((await found(null, 'bookmarked')).length).toBeGreaterThan(2);
  });
});

describe('My Mistakes (C.7)', () => {
  it('lists active wrong answers with wrong count and last date; remove and Undo flip the status only', async () => {
    await answer(2, 1);
    await answer(2, 2); // wrong twice
    await answer(3, 1);
    const list = await listMistakes(prisma, student, {});
    if (list.status !== 200) throw new Error('unexpected');
    expect(list.body.count).toBe(2);
    const two = list.body.items.find((i) => i.publicCode === mcqCode(2));
    expect(two).toMatchObject({ wrongCount: 2, type: 'MCQ' });
    expect(list.body.items[0]?.publicCode).toBe(mcqCode(3)); // most recent first

    expect(await setMistakeActive(prisma, student, mcqCode(2), false)).toMatchObject({
      status: 200,
    });
    const after = await listMistakes(prisma, student, {});
    expect(after.status === 200 && after.body.items.map((i) => i.publicCode)).toEqual([mcqCode(3)]);
    const row = await prisma.mistakeEntry.findFirstOrThrow({
      where: { userId: student.id, question: { publicCode: mcqCode(2) } },
    });
    expect(row).toMatchObject({ status: 'REMOVED', wrongCount: 2 }); // history kept

    expect(await setMistakeActive(prisma, student, mcqCode(2), true)).toMatchObject({
      status: 200,
    });
    const back = await listMistakes(prisma, student, {});
    expect(back.status === 200 && back.body.count).toBe(2);
  });

  it('Undo never resurrects a mastered entry; another student cannot touch mine; guests get 401', async () => {
    await answer(4, 1);
    await answer(4, 3);
    await answer(4, 3); // mastered
    expect(
      (await prisma.mistakeEntry.findFirstOrThrow({ where: { userId: student.id } })).status,
    ).toBe('MASTERED');
    await setMistakeActive(prisma, student, mcqCode(4), true);
    expect(
      (await prisma.mistakeEntry.findFirstOrThrow({ where: { userId: student.id } })).status,
    ).toBe('MASTERED');

    await answer(5, 1);
    expect(await setMistakeActive(prisma, other, mcqCode(5), false)).toMatchObject({ status: 404 });
    expect(
      (
        await prisma.mistakeEntry.findFirstOrThrow({
          where: {
            questionId: (
              await prisma.question.findUniqueOrThrow({ where: { publicCode: mcqCode(5) } })
            ).id,
          },
        })
      ).status,
    ).toBe('ACTIVE');
    expect(await setMistakeActive(prisma, null, mcqCode(5), false)).toMatchObject({ status: 401 });
    expect(await listMistakes(prisma, null, {})).toMatchObject({ status: 401 });
  });

  it('subject filter and an unknown subject', async () => {
    await answer(6, 1);
    const ok = await listMistakes(prisma, student, { subject: 'physics' });
    expect(ok.status === 200 && ok.body.items).toHaveLength(1);
    const none = await listMistakes(prisma, student, { subject: 'chemistry-zz' });
    expect(none.status === 200 && none.body.items).toEqual([]);
  });
});

describe('practice sessions from mistakes and bookmarks (STU-01, STU-02)', () => {
  const session = (source: 'mistakes' | 'bookmarks', user: AuthUser | null, subject?: string) =>
    buildPracticeSession(prisma, subject ? { source, subject } : { source }, 'seed1', {
      user,
      guestDeviceId: null,
      ipScopeKey: 'ip-a',
    });
  const codesOf = (r: Awaited<ReturnType<typeof session>>) =>
    r.status === 200 ? r.body.items.map((i) => i.question.publicCode) : [];

  it('a guest is 401 (OV-10), never a session', async () => {
    expect(await session('mistakes', null)).toMatchObject({ status: 401, code: 'LOGIN_REQUIRED' });
    expect(await session('bookmarks', null)).toMatchObject({ status: 401 });
  });

  it('mistakes: only my active mistakes, a removed one drops out, nothing answer-bearing', async () => {
    await answer(8, 1);
    await answer(9, 1);
    await setMistakeActive(prisma, student, mcqCode(9), false);
    const r = await session('mistakes', student);
    expect(codesOf(r)).toEqual([mcqCode(8)]);
    if (r.status === 200) {
      expect(r.body.heading).toEqual({ kind: 'mistakes', subject: null });
      expect(JSON.stringify(r.body)).not.toMatch(/GOLD-|correctPosition|isCorrect/);
    }
    // another student's mistakes are not mine
    expect(codesOf(await session('mistakes', other))).toEqual([]);
  });

  it('a passage block stays whole: one mistake in it brings every public member', async () => {
    await answer(BLOCK[1] as number, 1);
    const got = codesOf(await session('mistakes', student));
    expect(got.sort()).toEqual(BLOCK.map((n) => mcqCode(n)).sort());
  });

  it('bookmarks: my bookmarks, within a subject; an unknown subject is 404; examOnly never enters', async () => {
    await addBookmark(prisma, student, mcqCode(11));
    await addBookmark(prisma, student, mcqCode(12));
    expect(codesOf(await session('bookmarks', student)).sort()).toEqual(
      [mcqCode(11), mcqCode(12)].sort(),
    );
    expect(codesOf(await session('bookmarks', student, 'physics')).length).toBe(2);
    expect(await session('bookmarks', student, 'no-such-subject')).toMatchObject({ status: 404 });
    const id = (await prisma.question.findUniqueOrThrow({ where: { publicCode: mcqCode(12) } })).id;
    await prisma.question.update({ where: { id }, data: { examOnly: true } });
    try {
      expect(codesOf(await session('bookmarks', student))).toEqual([mcqCode(11)]);
    } finally {
      await prisma.question.update({ where: { id }, data: { examOnly: false } });
    }
  });
});

describe('status dots (C.10, K.7)', () => {
  it('unseen, correct, wrong and bookmarked; hidden questions omitted; never the chosen option', async () => {
    await answer(1, 3); // correct
    await answer(2, 1); // wrong
    await addBookmark(prisma, student, mcqCode(2));
    const r = await loadQuestionStatuses(prisma, student, [
      mcqCode(1),
      mcqCode(2),
      mcqCode(3),
      mcqCode(24), // exam-only
      mcqCode(22), // draft
      cqCode,
    ]);
    if (r.status !== 200) throw new Error('unexpected');
    expect(r.body.items[mcqCode(1)]).toEqual({ status: 'correct', bookmarked: false });
    expect(r.body.items[mcqCode(2)]).toEqual({ status: 'wrong', bookmarked: true });
    expect(r.body.items[mcqCode(3)]).toEqual({ status: 'unseen', bookmarked: false });
    expect(r.body.items[cqCode]).toEqual({ status: 'unseen', bookmarked: false });
    expect(Object.keys(r.body.items)).not.toContain(mcqCode(24));
    expect(Object.keys(r.body.items)).not.toContain(mcqCode(22));
    expect(JSON.stringify(r.body)).not.toMatch(/Option|selected|correctPosition/i);
    expect(await loadQuestionStatuses(prisma, null, [mcqCode(1)])).toMatchObject({ status: 401 });
    // someone else's state is not mine
    const o = await loadQuestionStatuses(prisma, other, [mcqCode(1), mcqCode(2)]);
    expect(o.status === 200 && o.body.items[mcqCode(2)]).toEqual({
      status: 'unseen',
      bookmarked: false,
    });
  });
});

describe('daily goal, streak and the Dhaka day (C.10)', () => {
  const dhaka = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+06:00`);
  const setGoal = (g: number, user = student) =>
    prisma.user.update({ where: { id: user.id }, data: { dailyGoal: g } });

  it('goalMet turns true on the answer that reaches the goal, and stays true after a raise', async () => {
    await setGoal(10);
    for (let n = 1; n <= 9; n++) await answer(n, 3, dhaka('2026-03-10', '10:00'));
    const day = new Date('2026-03-10T00:00:00Z');
    const key = { userId_day: { userId: student.id, day } };
    expect((await prisma.dailyActivity.findUniqueOrThrow({ where: key })).goalMet).toBe(false);
    await answer(10, 3, dhaka('2026-03-10', '10:05'));
    expect(await prisma.dailyActivity.findUniqueOrThrow({ where: key })).toMatchObject({
      answered: 10,
      goalMet: true,
    });
    await updateSettings(
      prisma,
      student,
      { displayName: 'রহিম', hscYear: null, dailyGoal: 50, uiLanguage: 'BN' },
      dhaka('2026-03-10', '11:00'),
    );
    expect((await prisma.dailyActivity.findUniqueOrThrow({ where: key })).goalMet).toBe(true);
  });

  it('lowering the goal re-evaluates today (answers already given now count)', async () => {
    for (let n = 1; n <= 12; n++) await answer(n, 3, dhaka('2026-03-11', '09:00'));
    const key = { userId_day: { userId: student.id, day: new Date('2026-03-11T00:00:00Z') } };
    expect((await prisma.dailyActivity.findUniqueOrThrow({ where: key })).goalMet).toBe(false);
    await updateSettings(
      prisma,
      student,
      { displayName: 'রহিম', hscYear: 2026, dailyGoal: 10, uiLanguage: 'EN' },
      dhaka('2026-03-11', '09:30'),
    );
    expect((await prisma.dailyActivity.findUniqueOrThrow({ where: key })).goalMet).toBe(true);
    const me = await prisma.user.findUniqueOrThrow({ where: { id: student.id } });
    expect(me).toMatchObject({ dailyGoal: 10, hscYear: 2026, uiLanguage: 'EN' });
  });

  it('23:50 and 00:10 Dhaka time count toward two different days; the streak survives an unmet today', async () => {
    await setGoal(10);
    for (let n = 1; n <= 10; n++) await answer(n, 3, dhaka('2026-03-12', '23:50'));
    for (let n = 1; n <= 3; n++) await answer(n, 3, dhaka('2026-03-13', '00:10'));
    const days = await prisma.dailyActivity.findMany({
      where: { userId: student.id },
      orderBy: { day: 'asc' },
    });
    expect(days.map((d) => [d.day.toISOString().slice(0, 10), d.answered, d.goalMet])).toEqual([
      ['2026-03-12', 10, true],
      ['2026-03-13', 3, false],
    ]);
    const strips = await loadHomeStrips(prisma, student, dhaka('2026-03-13', '00:15'));
    if (strips.status !== 200) throw new Error('unexpected');
    expect(strips.body.goal).toEqual({ answered: 3, goal: 10, met: false });
    expect(strips.body.streak.days).toBe(1); // yesterday met; today still to play
    // the same instant read as 23:50 the day before is still that day
    const before = await loadHomeStrips(prisma, student, dhaka('2026-03-12', '23:55'));
    expect(before.status === 200 && before.body.goal.answered).toBe(10);
  });

  it('one missed day is forgiven by the freeze; two in a row end the streak', async () => {
    const mark = (d: string) =>
      prisma.dailyActivity.create({
        data: {
          userId: student.id,
          day: new Date(`${d}T00:00:00Z`),
          answered: 30,
          correct: 20,
          goalMet: true,
        },
      });
    // met on 03-06, 03-07, (03-08 missed), 03-09, 03-10; today 03-10 met
    for (const d of ['2026-03-06', '2026-03-07', '2026-03-09', '2026-03-10']) await mark(d);
    const r = await loadHomeStrips(prisma, student, dhaka('2026-03-10', '12:00'));
    expect(r.status === 200 && r.body.streak).toEqual({ days: 4, freezeAvailable: false });
    await prisma.dailyActivity.deleteMany({
      where: { userId: student.id, day: new Date('2026-03-07T00:00:00Z') },
    });
    const r2 = await loadHomeStrips(prisma, student, dhaka('2026-03-10', '12:00'));
    expect(r2.status === 200 && r2.body.streak.days).toBe(2); // 03-09, 03-10 only: two misses before
  });

  it('the resume card points at the chapter of the last answered question; a guest is 401', async () => {
    const none = await loadHomeStrips(prisma, student, new Date());
    expect(none.status === 200 && none.body.resume).toBeNull();
    await answer(5, 3);
    const r = await loadHomeStrips(prisma, student, new Date());
    if (r.status !== 200) throw new Error('unexpected');
    expect(r.body.resume?.href).toBe(
      '/practice/session?source=chapter&subject=physics&paper=p1&chapter=c1',
    );
    expect(await loadHomeStrips(prisma, null)).toMatchObject({ status: 401 });
  });
});

describe('settings and the deletion request (C.14, C.1, OV-20)', () => {
  it('validates name, goal 10..200 and year; the database also refuses a goal outside 10..200', async () => {
    const base = { displayName: 'রহিম', hscYear: null, dailyGoal: 30, uiLanguage: 'BN' };
    for (const bad of [
      { ...base, dailyGoal: 9 },
      { ...base, dailyGoal: 201 },
      { ...base, displayName: '   ' },
      { ...base, hscYear: 1999 },
      { ...base, uiLanguage: 'FR' },
      { ...base, extra: 1 },
    ])
      expect(await updateSettings(prisma, student, bad)).toMatchObject({ status: 400 });
    expect(await updateSettings(prisma, student, { ...base, dailyGoal: 10 })).toEqual({
      status: 200,
    });
    expect(await updateSettings(prisma, student, { ...base, dailyGoal: 200 })).toEqual({
      status: 200,
    });
    expect(await updateSettings(prisma, null, base)).toMatchObject({ status: 401 });
    await expect(
      prisma.$executeRaw`UPDATE "User" SET "dailyGoal" = 5 WHERE id = ${student.id}::uuid`,
    ).rejects.toThrow();
  });

  it('OV-20: records the request, marks the account DELETED and revokes every session of this user only, with an audit row', async () => {
    const victim = await makeUser(prisma, { roles: ['STUDENT'], sessions: 3 });
    const bystander = await makeUser(prisma, { roles: ['STUDENT'], sessions: 2 });
    const t1 = new Date('2026-03-01T10:00:00Z');
    const r = await requestAccountDeletion(prisma, victim, t1);
    expect(r).toEqual({ status: 200, sessionsRevoked: 3 });
    expect(await prisma.session.count({ where: { userId: victim.id } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: bystander.id } })).toBe(2);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: victim.id } });
    expect(u.deleteRequestedAt?.toISOString()).toBe(t1.toISOString());
    expect(u.status).toBe('DELETED'); // sign-in is blocked from now on (config.int.test.ts); data goes after 30 days
    // asking again keeps the first request time
    await requestAccountDeletion(prisma, victim, new Date('2026-03-05T10:00:00Z'));
    expect(
      (
        await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })
      ).deleteRequestedAt?.toISOString(),
    ).toBe(t1.toISOString());
    const audit = await prisma.auditLog.findMany({
      where: { entityId: victim.id, action: 'account.delete_requested' },
    });
    expect(audit.length).toBeGreaterThan(0);
    expect(await requestAccountDeletion(prisma, null)).toMatchObject({ status: 401 });
    await prisma.session.deleteMany({ where: { userId: bystander.id } });
  });

  it('OV-20: a Super Admin cannot delete their own account (nothing changes)', async () => {
    const boss = await makeUser(prisma, { roles: ['SUPER_ADMIN'], sessions: 1 });
    expect(await requestAccountDeletion(prisma, boss)).toEqual({ status: 403, code: 'FORBIDDEN' });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: boss.id } });
    expect([u.status, u.deleteRequestedAt]).toEqual(['ACTIVE', null]);
    expect(await prisma.session.count({ where: { userId: boss.id } })).toBe(1);
    await prisma.session.deleteMany({ where: { userId: boss.id } });
  });
});
