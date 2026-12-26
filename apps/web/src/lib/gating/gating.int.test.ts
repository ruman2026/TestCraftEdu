import { uuidv7 } from '@hsc/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PracticeSource } from '@/dto/student/practice-session';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { loadHscChapterMore, loadHscChapterPage } from '@/lib/hsc-pages';
import { admin, prisma, wipe } from '@/lib/imports/test-support';
import { seedDefaultPlans } from '@/lib/plans/test-support';
import { grantPremiumForTests } from '@/lib/plans/test-support';
import { checkPracticeAnswer } from '@/lib/practice/check';
import { buildPracticeSession } from '@/lib/practice/session';
import { loadChapterQuestions } from '@/lib/public-browse';
import { BLOCK, MARK, buildPublicWorld, openChapters } from '@/lib/public-test-world';
import { resolveGuestIdentity } from '@/lib/reveal/guest-limits';
import { revealQuestion, type RevealCaller } from '@/lib/reveal/reveal';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import { PREVIEW_MIN_ITEMS, bypassesGating, chapterPreviewCutoff, previewKeep } from './preview';

// P2-S10a: chapter preview gating, the CQ answer paywall and the daily practice-check limit against real PostgreSQL.
// The public world has 23 public questions in physics / p1 / c1 (22 MCQs, the last of them 25, and one CQ; 19..21 are
// one passage block), all mapped to the topic kinetic-energy. The default preview is 30% unless a test says otherwise.

const SECRET = 's'.repeat(40);
const CH = { subject: 'physics', paper: 'p1', chapter: 'c1' } as const;
const CHAPTER: PracticeSource = { source: 'chapter', ...CH };
const TOPIC: PracticeSource = { ...CHAPTER, source: 'topic', topic: 'kinetic-energy' };

let mcqCode: (n: number) => string;
let cqCode: string;
let chapterId: string;
let student: AuthUser;
let premium: AuthUser;
let staff: AuthUser;
/** The chapter's public question ids in the order every list pages them in. */
let ordered: string[];
let blockIds: string[];

const setDefault = (value: number) =>
  prisma.appSetting.upsert({
    where: { key: 'defaultFreeChapterPreviewPercent' },
    create: { key: 'defaultFreeChapterPreviewPercent', value },
    update: { value },
  });
const setChapter = (freePreviewPercent: number | null) =>
  prisma.chapter.update({ where: { id: chapterId }, data: { freePreviewPercent } });
const cutoff = () => chapterPreviewCutoff(prisma, { id: chapterId, freePreviewPercent: null }, 30);
const codesOf = async (ids: string[]) =>
  (
    await prisma.question.findMany({ where: { id: { in: ids } }, select: { publicCode: true } })
  ).map((q) => q.publicCode);

beforeAll(async () => {
  ({ mcqCode, cqCode } = await buildPublicWorld());
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  premium = await makeUser(prisma, { roles: ['STUDENT'] });
  staff = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
  chapterId = (await prisma.chapter.findFirstOrThrow({ where: { slug: 'c1' } })).id;
  ordered = (
    await prisma.question.findMany({
      where: { ...PUBLIC_QUESTION_WHERE, mappings: { some: { chapterId } } },
      orderBy: { id: 'asc' },
      select: { id: true },
    })
  ).map((q) => q.id);
  blockIds = (
    await prisma.question.findMany({
      where: { publicCode: { in: BLOCK.map(mcqCode) } },
      orderBy: { id: 'asc' },
      select: { id: true },
    })
  ).map((q) => q.id);
  expect(ordered).toHaveLength(23);
  expect(blockIds).toHaveLength(3);
});
afterAll(async () => {
  await prisma.entitlement.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.appSetting.deleteMany();
  await prisma.chapter.updateMany({ data: { freePreviewPercent: null } });
  await prisma.entitlement.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.featureUsage.deleteMany();
  await prisma.userQuestionState.deleteMany();
  await seedDefaultPlans(prisma);
  await grantPremiumForTests(prisma, premium.id);
});

describe('the free set of a chapter', () => {
  it('is the first max(3, ceil(total * percent / 100)) public questions in list order', async () => {
    await setDefault(30);
    const c = await chapterPreviewCutoff(prisma, { id: chapterId, freePreviewPercent: null }, 30);
    const keep = previewKeep(23, 30);
    expect(keep).toBe(7);
    expect(c).toMatchObject({ gated: true, total: 23, percent: 30 });
    // the 7th question, unless it cuts a passage block (then the cutoff moves to the block's end)
    const edge = ordered[keep - 1] as string;
    expect(c.cutoffId && c.cutoffId >= edge).toBe(true);
  });

  it('the chapter own percent beats the default, 100 opens everything, 0 still opens the minimum', async () => {
    const at = (p: number | null, d: number) =>
      chapterPreviewCutoff(prisma, { id: chapterId, freePreviewPercent: p }, d);
    expect((await at(100, 10)).gated).toBe(false);
    expect((await at(null, 100)).gated).toBe(false);
    expect((await at(null, 30)).gated).toBe(true);
    expect((await at(100, 0)).gated).toBe(false);
    const none = await at(0, 30);
    expect(none.gated).toBe(true);
    expect(ordered.indexOf(none.cutoffId as string) + 1).toBeGreaterThanOrEqual(PREVIEW_MIN_ITEMS);
  });

  it('never splits a passage block: a cut inside it moves to the last member', async () => {
    const first = ordered.indexOf(blockIds[0] as string) + 1; // 1-based position of the block start
    // a percent whose keep lands exactly on the first block member
    const pct = Math.floor((first * 100) / 23);
    expect(previewKeep(23, pct)).toBe(first);
    const c = await chapterPreviewCutoff(prisma, { id: chapterId, freePreviewPercent: pct }, 30);
    expect(c.gated).toBe(true);
    expect(c.cutoffId).toBe(blockIds[2]); // the whole block is free, not its first member only
    // and with the cut one before the block, the block stays out entirely
    const before = Math.floor(((first - 1) * 100) / 23);
    if (previewKeep(23, before) === first - 1 && first - 1 >= PREVIEW_MIN_ITEMS) {
      const c2 = await chapterPreviewCutoff(
        prisma,
        { id: chapterId, freePreviewPercent: before },
        30,
      );
      expect(c2.cutoffId).toBe(ordered[first - 2]);
      expect(blockIds.every((id) => (c2.cutoffId as string) < id)).toBe(true);
    }
  });

  it('a hidden, draft, sample or examOnly question is never counted', async () => {
    const c = await cutoff();
    expect(c.total).toBe(23); // 22 MCQ + the CQ; the draft, the sample and the examOnly question are out
  });
});

describe('the chapter list (PUB-11 / PUB-12 and "load more")', () => {
  it('free view: only the free set, and `locked` says how many remain and where a Premium student resumes', async () => {
    await setDefault(30);
    const page = await loadHscChapterPage(prisma, CH);
    const c = await cutoff();
    const free = ordered.filter((id) => id <= (c.cutoffId as string));
    expect(page?.items.map((i) => i.publicCode).sort()).toEqual((await codesOf(free)).sort());
    expect(page?.nextCursor).toBeNull();
    expect(page?.locked).toMatchObject({ remaining: 23 - free.length });
    // no answer, explanation or option key anywhere in the page (N.7): only counts and a cursor were added
    expect(JSON.stringify(page)).not.toContain(MARK);
    expect(JSON.stringify(page)).not.toMatch(/correctPosition|isCorrect|answerKey/);
  });

  it('free view with a cursor stops at the free set too (a client cannot page past it)', async () => {
    await setDefault(30);
    const c = await cutoff();
    const free = ordered.filter((id) => id <= (c.cutoffId as string));
    const more = await loadHscChapterMore(prisma, CH, free[1] as string);
    expect(more?.items.map((i) => i.publicCode).sort()).toEqual(
      (await codesOf(free.slice(2))).sort(),
    );
    expect(more?.locked).toMatchObject({ remaining: 23 - free.length });
    const beyond = await loadHscChapterMore(prisma, CH, c.cutoffId as string);
    expect(beyond?.items).toEqual([]);
  });

  it('full view (Premium and staff): everything, and the resume cursor continues exactly where the free set ended', async () => {
    await setDefault(30);
    const free = await loadHscChapterPage(prisma, CH);
    const resume = free?.locked?.resumeCursor as string;
    expect(resume).toBeTruthy();
    const rest = await loadHscChapterMore(prisma, CH, resume, 'full');
    expect(rest?.locked).toBeUndefined();
    const all = [
      ...(free?.items.map((i) => i.publicCode) ?? []),
      ...(rest?.items.map((i) => i.publicCode) ?? []),
    ];
    expect(new Set(all).size).toBe(all.length); // no overlap, no gap
    expect(all.sort()).toEqual((await codesOf(ordered)).sort());
  });

  it('a fully free chapter has no `locked` and no limit', async () => {
    await setDefault(30);
    await setChapter(100);
    const page = await loadHscChapterPage(prisma, CH);
    expect(page?.locked).toBeNull();
    // walk every page: 23 questions, none locked, whatever the page size
    const seen = new Set((page?.items ?? []).map((i) => i.publicCode));
    let cursor = page?.nextCursor ?? null;
    while (cursor) {
      const next = await loadChapterQuestions(prisma, { ...slugs(), cursor, limit: 20 });
      expect(next?.locked).toBeUndefined();
      for (const i of next?.items ?? []) seen.add(i.publicCode);
      cursor = next?.nextCursor ?? null;
    }
    expect(seen.size).toBe(23);
  });

  it('a topic page is cut by the same chapter free set (a chapter cannot be unlocked topic by topic)', async () => {
    await setDefault(30);
    const c = await cutoff();
    const free = ordered.filter((id) => id <= (c.cutoffId as string));
    const topic = await loadHscChapterPage(prisma, { ...CH, topic: 'kinetic-energy' });
    expect(topic?.items.map((i) => i.publicCode).sort()).toEqual((await codesOf(free)).sort());
    expect(topic?.locked).toMatchObject({ remaining: 23 - free.length });
  });
});

const slugs = () => ({ subjectSlug: 'physics', paperSlug: 'p1', chapterSlug: 'c1' });

describe('who bypasses gating', () => {
  it('Premium and staff do, guests, Free students and suspended accounts do not', async () => {
    expect(await bypassesGating(prisma, null)).toBe(false);
    expect(await bypassesGating(prisma, student)).toBe(false);
    expect(await bypassesGating(prisma, premium)).toBe(true);
    expect(await bypassesGating(prisma, staff)).toBe(true);
    expect(await bypassesGating(prisma, { ...premium, status: 'SUSPENDED' })).toBe(false);
  });

  it('an expired Premium entitlement is Free again (read from the database, not a cache)', async () => {
    const lapsed = await makeUser(prisma, { roles: ['STUDENT'] });
    await grantPremiumForTests(prisma, lapsed.id, {
      startsAt: new Date(Date.now() - 10 * 86_400_000),
      endsAt: new Date(Date.now() - 86_400_000),
    });
    expect(await bypassesGating(prisma, lapsed)).toBe(false);
  });
});

describe('practice sessions on a chapter', () => {
  const session = (source: PracticeSource, user: AuthUser | null, size?: number) =>
    buildPracticeSession(prisma, source, 'seed', {
      user,
      guestDeviceId: user ? null : 'guest-device-1',
      ipScopeKey: 'ip-a',
    }).then(async (r) => {
      void size;
      if (r.status !== 200) throw new Error(JSON.stringify(r));
      return r.body.items.map((i) => i.question.publicCode);
    });

  it('a Free student and a guest practise only the free set, for the chapter and for a topic', async () => {
    await setDefault(30);
    await prisma.appSetting.create({ data: { key: 'practiceSessionSize', value: 50 } });
    const c = await cutoff();
    const free = new Set(await codesOf(ordered.filter((id) => id <= (c.cutoffId as string))));
    for (const source of [CHAPTER, TOPIC]) {
      const mine = await session(source, student);
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((code) => free.has(code))).toBe(true);
      expect(mine.length).toBeLessThan(23);
      const theirs = await session(source, null);
      expect(theirs.every((code) => free.has(code))).toBe(true);
    }
  });

  it('Premium and staff practise the whole chapter', async () => {
    await setDefault(30);
    await prisma.appSetting.create({ data: { key: 'practiceSessionSize', value: 50 } });
    expect(await session(CHAPTER, premium)).toHaveLength(23);
    expect(await session(TOPIC, staff)).toHaveLength(23);
  });

  it('a fully free chapter is fully practiceable by a Free student', async () => {
    await setDefault(30);
    await setChapter(100);
    await prisma.appSetting.create({ data: { key: 'practiceSessionSize', value: 50 } });
    expect(await session(CHAPTER, student)).toHaveLength(23);
  });
});

describe('CQ answers (POST /reveal)', () => {
  const asUser = (user: AuthUser): RevealCaller => ({ user, guest: null, ipScopeKey: 'ip-a' });
  const guest = (): RevealCaller => ({
    user: null,
    guest: resolveGuestIdentity(SECRET, undefined),
    ipScopeKey: 'ip-a',
  });
  const PAYWALL = {
    status: 403,
    code: 'PLAN_LIMIT',
    body: {
      code: 'PLAN_LIMIT',
      featureKey: 'CQ_ANSWER_VIEW',
      limit: null,
      used: 0,
      reason: 'NOT_INCLUDED',
    },
  };

  it('in a gated chapter a guest and a Free student get 403 PLAN_LIMIT with no answer; Premium and staff get all four', async () => {
    await setDefault(30);
    expect(await revealQuestion(prisma, cqCode, guest())).toEqual(PAYWALL);
    expect(await revealQuestion(prisma, cqCode, asUser(student))).toEqual(PAYWALL);
    for (const who of [premium, staff]) {
      const r = await revealQuestion(prisma, cqCode, asUser(who));
      expect(r.status).toBe(200);
      expect(JSON.stringify(r)).toContain(`${MARK}CQ-KA`);
    }
    expect(JSON.stringify(await revealQuestion(prisma, cqCode, asUser(student)))).not.toContain(
      MARK,
    );
  });

  it('a 403 consumes no guest quota and does not touch MCQ answers', async () => {
    await setDefault(30);
    for (let i = 0; i < 15; i++)
      expect((await revealQuestion(prisma, cqCode, guest())).status).toBe(403);
    expect((await revealQuestion(prisma, mcqCode(1), guest())).status).toBe(200); // MCQ reveal is the guest quota's business
  });

  it('in a fully free chapter the old rules hold: a guest is asked to sign in, a Free student gets the answers', async () => {
    await setDefault(30);
    await setChapter(100);
    expect(await revealQuestion(prisma, cqCode, guest())).toEqual({
      status: 401,
      code: 'LOGIN_REQUIRED',
    });
    const r = await revealQuestion(prisma, cqCode, asUser(student));
    expect(r.status).toBe(200);
    expect(JSON.stringify(r)).toContain(`${MARK}CQ-GHA`);
  });

  it('a question in several chapters is open as soon as ONE of them is fully free', async () => {
    await setDefault(30);
    const other = await prisma.chapter.findFirstOrThrow({ where: { slug: 'c2' } });
    const q = await prisma.question.findUniqueOrThrow({
      where: { publicCode: cqCode },
      select: { id: true },
    });
    const m = await prisma.questionAcademicMapping.findFirstOrThrow({
      where: { questionId: q.id },
    });
    await prisma.questionAcademicMapping.create({
      data: { ...m, id: uuidv7(), chapterId: other.id, topicId: null, isPrimary: false },
    });
    try {
      expect((await revealQuestion(prisma, cqCode, asUser(student))).status).toBe(403);
      await prisma.chapter.update({ where: { id: other.id }, data: { freePreviewPercent: 100 } });
      expect((await revealQuestion(prisma, cqCode, asUser(student))).status).toBe(200);
    } finally {
      await prisma.chapter.update({ where: { id: other.id }, data: { freePreviewPercent: null } });
      await prisma.questionAcademicMapping.deleteMany({
        where: { questionId: q.id, chapterId: other.id },
      });
    }
  });

  it('409 IN_EXAM comes before the paywall: a student with the CQ in an open attempt hears IN_EXAM', async () => {
    await setDefault(30);
    const exam = await prisma.exam.create({
      data: {
        id: uuidv7(),
        kind: 'CUSTOM',
        title: 't',
        ownerType: 'STUDENT',
        createdById: admin.id,
        durationSeconds: 600,
      },
    });
    const attempt = await prisma.examAttempt.create({
      data: {
        id: uuidv7(),
        examId: exam.id,
        userId: student.id,
        attemptNo: 1,
        status: 'IN_PROGRESS',
        startedAt: new Date(),
        deadlineAt: new Date(Date.now() + 600_000),
        activeDeviceId: 'dev',
        activeDeviceSince: new Date(),
      },
    });
    const q = await prisma.question.findUniqueOrThrow({
      where: { publicCode: cqCode },
      select: { id: true, currentVersionId: true },
    });
    await prisma.attemptItem.create({
      data: {
        id: uuidv7(),
        attemptId: attempt.id,
        position: 1,
        questionId: q.id,
        questionVersionId: q.currentVersionId as string,
        optionOrder: [],
        marks: 1,
        negativeMarks: 0,
      },
    });
    expect(await revealQuestion(prisma, cqCode, asUser(student))).toEqual({
      status: 409,
      code: 'IN_EXAM',
    });
    await prisma.examAttempt.update({ where: { id: attempt.id }, data: { status: 'SUBMITTED' } });
    expect((await revealQuestion(prisma, cqCode, asUser(student))).status).toBe(403);
  });

  it('MCQ answers are never gated by the preview', async () => {
    await setDefault(0);
    for (const who of [asUser(student), guest()])
      expect((await revealQuestion(prisma, mcqCode(25), who)).status).toBe(200);
  });
});

describe('PRACTICE_CHECKS_PER_DAY (Free: 20 a day by default)', () => {
  const T0 = new Date('2027-01-10T04:00:00Z');
  const NEXT_DAY = new Date(T0.getTime() + 24 * 3_600_000);
  const check = (n: number, user: AuthUser = student, now = T0) =>
    checkPracticeAnswer(
      prisma,
      { publicCode: mcqCode(n), versionNo: 1, selectedPosition: 3 },
      { user, guest: null, ipScopeKey: 'ip-a' },
      now,
    );
  const used = (user: AuthUser = student) =>
    prisma.featureUsage.count({
      where: { userId: user.id, featureKey: 'PRACTICE_CHECKS_PER_DAY' },
    });
  /** Edit the Free plan's number the way an admin would (ADM-18); null = unlimited. */
  const withLimit = async (n: number | null) => {
    await prisma.planFeatureLimit.updateMany({
      where: { featureKey: 'PRACTICE_CHECKS_PER_DAY', plan: { code: 'STUDENT_FREE' } },
      data: { limitValue: n },
    });
  };

  it('the seed default is 20 a day on Free; the 21st distinct question is refused with the OV-12 body', async () => {
    const free = await prisma.planFeatureLimit.findFirstOrThrow({
      where: { featureKey: 'PRACTICE_CHECKS_PER_DAY', plan: { code: 'STUDENT_FREE' } },
    });
    expect([free.limitValue, free.period, free.enabled]).toEqual([20, 'DAY', true]);
    const mcqs = [...Array.from({ length: 21 }, (_, i) => i + 1), 25]; // 22 public MCQs
    for (const n of mcqs.slice(0, 20)) expect((await check(n)).status, `check ${n}`).toBe(200);
    expect(await used()).toBe(20);
    const refused = await check(mcqs[20] as number);
    expect(refused).toMatchObject({
      status: 409,
      code: 'PLAN_LIMIT',
      body: { code: 'PLAN_LIMIT', featureKey: 'PRACTICE_CHECKS_PER_DAY', limit: 20, used: 20 },
    });
    expect(JSON.stringify(refused)).not.toMatch(/correctPosition|isCorrect/);
  });

  it('a refused check records nothing (no answer state, no usage), and re-checking a counted question is free', async () => {
    await withLimit(2);
    expect((await check(1)).status).toBe(200);
    expect((await check(2)).status).toBe(200);
    const before = await prisma.userQuestionState.count({ where: { userId: student.id } });
    expect((await check(3)).status).toBe(409);
    expect(await prisma.userQuestionState.count({ where: { userId: student.id } })).toBe(before);
    expect(await used()).toBe(2);
    expect((await check(1)).status).toBe(200); // same question again: the same row, not a second use
    expect(await used()).toBe(2);
  });

  it('resets on the next Dhaka day', async () => {
    await withLimit(1);
    expect((await check(1)).status).toBe(200);
    expect((await check(2)).status).toBe(409);
    expect((await check(2, student, NEXT_DAY)).status).toBe(200);
  });

  it('concurrent checks at 2 of 3 never overshoot', async () => {
    await withLimit(3);
    await check(1);
    await check(2);
    const out = await Promise.all([3, 4, 5, 6, 7, 8].map((n) => check(n)));
    expect(out.filter((o) => o.status === 200)).toHaveLength(1);
    expect(await used()).toBe(3);
  });

  it('Premium is unlimited, also when the Premium plan has no row for the feature (older database)', async () => {
    await withLimit(1);
    for (let n = 1; n <= 6; n++) expect((await check(n, premium)).status).toBe(200);
    await prisma.planFeatureLimit.deleteMany({ where: { featureKey: 'PRACTICE_CHECKS_PER_DAY' } });
    for (let n = 7; n <= 12; n++) expect((await check(n, premium)).status).toBe(200);
    // ...while Free with no row falls back to the 20 a day of the seed, never to unlimited
    for (let n = 1; n <= 20; n++) expect((await check(n)).status, `free ${n}`).toBe(200);
    expect((await check(21)).status).toBe(409);
  });

  it('a limit of null (admin edit) means unlimited on Free', async () => {
    await withLimit(null);
    for (let n = 1; n <= 22 && n !== 22; n++) expect((await check(n)).status).toBe(200);
    expect(await used()).toBe(0); // unlimited plans write no usage rows
  });

  it('guests are bound by their own daily limits, not by this one (nothing is written for them)', async () => {
    const r = await checkPracticeAnswer(
      prisma,
      { publicCode: mcqCode(1), versionNo: 1, selectedPosition: 3 },
      { user: null, guest: resolveGuestIdentity(SECRET, undefined), ipScopeKey: 'ip-a' },
      T0,
    );
    expect(r.status).toBe(200);
    expect(
      await prisma.featureUsage.count({ where: { featureKey: 'PRACTICE_CHECKS_PER_DAY' } }),
    ).toBe(0);
  });
});

describe('the default percent setting', () => {
  it('with no row the registry default (30) applies; a stored value wins; junk falls back to the default', async () => {
    const dflt = () => cutoff().then((c) => c.percent);
    expect(await dflt()).toBe(30);
    await openChapters();
    // cutoff() passes 30 explicitly: read the setting through the loader instead
    const { readDefaultPreviewPercent } = await import('./preview');
    expect(await readDefaultPreviewPercent(prisma)).toBe(100);
    await prisma.appSetting.update({
      where: { key: 'defaultFreeChapterPreviewPercent' },
      data: { value: 'lots' },
    });
    expect(await readDefaultPreviewPercent(prisma)).toBe(30);
    await prisma.appSetting.update({
      where: { key: 'defaultFreeChapterPreviewPercent' },
      data: { value: 101 },
    });
    expect(await readDefaultPreviewPercent(prisma)).toBe(30);
    await prisma.appSetting.deleteMany();
    expect(await readDefaultPreviewPercent(prisma)).toBe(30);
  });
});
