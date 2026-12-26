import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ModelTestSettingsDTO } from '@/dto/admin/model-tests';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { createCustomExam } from '@/lib/exams/create';
import { startAttempt } from '@/lib/exams/attempt';
import {
  addQuestions,
  createModelTest,
  publishModelTest,
  updateModelTest,
  type ModelTestActor,
} from '@/lib/exams/model-tests';
import { prisma, wipe } from '@/lib/imports/test-support';
import { checkPracticeAnswer } from '@/lib/practice/check';
import { buildPracticeSession } from '@/lib/practice/session';
import { buildPublicWorld } from '@/lib/public-test-world';
import { checkFeatureLimit, claimMistakeSession } from './limits';
import { ensureDefaultPlans, grantPremiumForTests } from './test-support';

// PRD I.2, I.6, D.10 against real PostgreSQL: the Free limits are enforced on the server from the database, inside the
// transaction that does the work, and Premium lifts them. Downgrade never removes anything.

let mcqCode: (n: number) => string;
let admin: ModelTestActor;
let student: AuthUser;
let other: AuthUser;
const DEV = 'device-aaaaaaaa';
const T0 = new Date('2027-01-10T04:00:00Z'); // 10:00 in Dhaka
const NEXT_DAY = new Date('2027-01-10T18:30:00Z'); // 00:30 the next Dhaka day

beforeAll(async () => {
  ({ mcqCode } = await buildPublicWorld());
  const a = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
  admin = { user: { ...a, editorSubjectIds: [] }, ipHash: null };
  student = await makeUser(prisma, { roles: ['STUDENT'] });
  other = await makeUser(prisma, { roles: ['STUDENT'] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.attemptCorrectionNotice.deleteMany();
  await prisma.attemptAnswer.deleteMany();
  await prisma.attemptEvent.deleteMany();
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    await tx.attemptItem.deleteMany();
    await tx.examQuestion.deleteMany();
  });
  await prisma.examAttempt.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.featureUsage.deleteMany();
  await prisma.mistakeEntry.deleteMany();
  await prisma.userQuestionState.deleteMany();
  await prisma.dailyActivity.deleteMany();
  await prisma.entitlement.deleteMany();
  await ensureDefaultPlans(prisma);
});

const CUSTOM = {
  subject: 'physics',
  paper: 'p1',
  chapters: ['c1'],
  count: 5,
  durationMinutes: 20,
  negativeMarks: 0 as const,
};
async function startCustom(user = student, now = T0) {
  const r = await createCustomExam(prisma, user, CUSTOM, now);
  if (r.status !== 201) throw new Error(`create ${JSON.stringify(r)}`);
  return startAttempt(prisma, user, { examId: r.body.examId, deviceId: DEV }, null, now);
}

describe('EXAMS_PER_DAY (Free: 3 a day)', () => {
  it('the 4th custom exam of the Dhaka day is refused with the OV-12 body; other students and the next day are unaffected', async () => {
    for (let i = 0; i < 3; i++) expect((await startCustom()).status).toBe(200);
    const fourth = await startCustom();
    expect(fourth).toMatchObject({
      status: 409,
      code: 'PLAN_LIMIT',
      body: { featureKey: 'EXAMS_PER_DAY', limit: 3, used: 3, reason: 'LIMIT_REACHED' },
    });
    expect(await prisma.examAttempt.count({ where: { userId: student.id } })).toBe(3); // nothing half-created
    expect((await startCustom(other)).status).toBe(200);
    expect((await startCustom(student, NEXT_DAY)).status).toBe(200); // 00:30 Dhaka: a new day
  });

  it('resuming an open attempt is never blocked by the limit', async () => {
    const r = await createCustomExam(prisma, student, CUSTOM, T0);
    if (r.status !== 201) throw new Error('create');
    const first = await startAttempt(
      prisma,
      student,
      { examId: r.body.examId, deviceId: DEV },
      null,
      T0,
    );
    expect(first.status).toBe(200);
    for (let i = 0; i < 2; i++) await startCustom();
    const again = await startAttempt(
      prisma,
      student,
      { examId: r.body.examId, deviceId: DEV },
      null,
      T0,
    );
    expect(again).toMatchObject({ status: 200, body: { resumed: true } });
  });

  it('concurrent starts at 2 of 3 never overshoot (row lock)', async () => {
    for (let i = 0; i < 2; i++) await startCustom();
    const ids = await Promise.all(
      [1, 2, 3, 4].map(async () => {
        const r = await createCustomExam(prisma, student, CUSTOM, T0);
        return r.status === 201 ? r.body.examId : '';
      }),
    );
    const out = await Promise.all(
      ids.map((examId) => startAttempt(prisma, student, { examId, deviceId: DEV }, null, T0)),
    );
    expect(out.filter((o) => o.status === 200)).toHaveLength(1);
    expect(out.filter((o) => o.status === 409)).toHaveLength(3);
    expect(await prisma.examAttempt.count({ where: { userId: student.id } })).toBe(3);
  });

  it('Premium is unlimited, and a lapsed Premium is Free again (limit applies to new starts only)', async () => {
    await grantPremiumForTests(prisma, student.id, {
      startsAt: new Date(T0.getTime() - 86_400_000),
      endsAt: new Date(T0.getTime() + 3_600_000),
    });
    for (let i = 0; i < 5; i++) expect((await startCustom()).status).toBe(200);
    // an hour after the entitlement ended: Free, and today's 5 starts already exceed the allowance
    const later = new Date(T0.getTime() + 2 * 3_600_000);
    expect(await startCustom(student, later)).toMatchObject({ status: 409, code: 'PLAN_LIMIT' });
    expect(await prisma.examAttempt.count({ where: { userId: student.id } })).toBe(5); // nothing deleted
  });

  it('checkFeatureLimit reads the database, not a cache: changing the plan row changes the next answer', async () => {
    expect(await checkFeatureLimit(prisma, student.id, 'EXAMS_PER_DAY', T0)).toMatchObject({
      allowed: true,
      limit: 3,
      used: 0,
    });
    await prisma.planFeatureLimit.update({
      where: {
        planId_featureKey: {
          planId: (await ensureDefaultPlans(prisma)).free.id,
          featureKey: 'EXAMS_PER_DAY',
        },
      },
      data: { limitValue: 0 },
    });
    expect(await checkFeatureLimit(prisma, student.id, 'EXAMS_PER_DAY', T0)).toMatchObject({
      allowed: false,
      limit: 0,
    });
  });
});

describe('MODEL_TEST_ACCESS (Premium model tests)', () => {
  const SETTINGS: ModelTestSettingsDTO = {
    title: 'মডেল টেস্ট',
    durationMinutes: 20,
    marksPerCorrect: 1,
    negativeMarksPerWrong: 0,
    ranked: false,
    shuffleQuestions: false,
    shuffleOptions: false,
    maxAttemptsPerUser: 1,
    windowStartAt: null,
    windowEndAt: null,
    resultReleaseAt: null,
    requiredFeature: 'MODEL_TEST_ACCESS',
  };
  async function premiumTest(): Promise<string> {
    const c = await createModelTest(prisma, admin, { title: SETTINGS.title }, T0);
    if (!c.ok) throw new Error('create');
    const u = await updateModelTest(prisma, admin, c.examId, SETTINGS);
    if (!u.ok) throw new Error(`update ${JSON.stringify(u)}`);
    const a = await addQuestions(prisma, admin, {
      examId: c.examId,
      publicCodes: [1, 2, 3, 4, 5].map(mcqCode),
    });
    if (!a.ok) throw new Error('add');
    const p = await publishModelTest(prisma, admin, c.examId, T0);
    if (!p.ok) throw new Error(`publish ${JSON.stringify(p)}`);
    return c.examId;
  }

  it('a Free student is refused with NOT_INCLUDED; Premium starts it; a lapsed Premium cannot start a new one', async () => {
    const examId = await premiumTest();
    expect(await startAttempt(prisma, student, { examId, deviceId: DEV }, null, T0)).toMatchObject({
      status: 409,
      code: 'PLAN_LIMIT',
      body: { featureKey: 'MODEL_TEST_ACCESS', reason: 'NOT_INCLUDED', limit: null },
    });
    expect(await prisma.examAttempt.count({ where: { examId } })).toBe(0);

    await grantPremiumForTests(prisma, student.id, {
      startsAt: new Date(T0.getTime() - 86_400_000),
      endsAt: new Date(T0.getTime() + 3_600_000),
    });
    expect((await startAttempt(prisma, student, { examId, deviceId: DEV }, null, T0)).status).toBe(
      200,
    );
    expect((await startAttempt(prisma, other, { examId, deviceId: DEV }, null, T0)).status).toBe(
      409,
    );
  });

  it('a free model test (no requiredFeature) stays open to a Free student', async () => {
    const c = await createModelTest(prisma, admin, { title: 'ফ্রি মডেল টেস্ট' }, T0);
    if (!c.ok) throw new Error('create');
    await updateModelTest(prisma, admin, c.examId, { ...SETTINGS, requiredFeature: null });
    await addQuestions(prisma, admin, { examId: c.examId, publicCodes: [1, 2, 3].map(mcqCode) });
    await publishModelTest(prisma, admin, c.examId, T0);
    expect(
      (await startAttempt(prisma, student, { examId: c.examId, deviceId: DEV }, null, T0)).status,
    ).toBe(200);
  });
});

describe('MISTAKE_PRACTICE_SESSIONS_PER_DAY (Free: 3 a day)', () => {
  const wrong = (n: number) =>
    checkPracticeAnswer(
      prisma,
      { publicCode: mcqCode(n), versionNo: 1, selectedPosition: 1 },
      { user: student, guest: null, ipScopeKey: 'ip-a' },
      T0,
    );
  const session = (seed: string, user: AuthUser = student, now = T0) =>
    buildPracticeSession(
      prisma,
      { source: 'mistakes' },
      seed,
      { user, guestDeviceId: null, ipScopeKey: 'ip-a' },
      now,
    );

  it('the 4th NEW session of the day is refused; a reload of an already-counted session (same seed) is free', async () => {
    await wrong(1);
    await wrong(2);
    for (const seed of ['s1', 's2', 's3']) expect((await session(seed)).status).toBe(200);
    expect(await session('s1')).toMatchObject({ status: 200 }); // reload
    expect(await session('s4')).toMatchObject({
      status: 409,
      code: 'PLAN_LIMIT',
      body: { featureKey: 'MISTAKE_PRACTICE_SESSIONS_PER_DAY', limit: 3, used: 3 },
    });
    expect(await session('s4', student, NEXT_DAY)).toMatchObject({ status: 200 }); // next Dhaka day
  });

  it('the mistakes list stays visible and an empty session uses no allowance', async () => {
    expect(await session('e1')).toMatchObject({ status: 200 });
    expect(await prisma.featureUsage.count({ where: { userId: student.id } })).toBe(0);
    await wrong(1);
    for (const seed of ['a', 'b', 'c']) await session(seed);
    expect(
      await prisma.mistakeEntry.count({ where: { userId: student.id, status: 'ACTIVE' } }),
    ).toBe(1);
  });

  it('Premium is unlimited; another source (chapter/bookmarks) is never counted', async () => {
    await grantPremiumForTests(prisma, student.id, {
      startsAt: new Date(T0.getTime() - 86_400_000),
    });
    await wrong(1);
    for (const seed of ['a', 'b', 'c', 'd', 'e']) expect((await session(seed)).status).toBe(200);
  });

  it('concurrent new sessions at 2 of 3 never overshoot', async () => {
    await wrong(1);
    await session('x1');
    await session('x2');
    const out = await Promise.all(['y1', 'y2', 'y3', 'y4'].map((s) => session(s)));
    expect(out.filter((o) => o.status === 200)).toHaveLength(1);
    // The practice check that made the mistake is a (different) feature row: count only the sessions.
    expect(
      await prisma.featureUsage.count({
        where: { userId: student.id, featureKey: 'MISTAKE_PRACTICE_SESSIONS_PER_DAY' },
      }),
    ).toBe(3);
  });

  it('claimMistakeSession is idempotent per seed inside one day', async () => {
    expect(await claimMistakeSession(prisma, student.id, 'same', T0)).toEqual({ ok: true });
    expect(await claimMistakeSession(prisma, student.id, 'same', T0)).toEqual({ ok: true });
    expect(await prisma.featureUsage.count({ where: { userId: student.id } })).toBe(1);
  });
});
