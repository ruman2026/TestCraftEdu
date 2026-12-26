import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { uuidv7 } from '@hsc/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PracticeHubPageView } from '@/components/student/practice-page-views';
import { QuestionPageView } from '@/components/student/question-page-view';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import {
  admin,
  appearance,
  file,
  importFile,
  mapping,
  mcq,
  prisma,
  wipe,
} from '@/lib/imports/test-support';
import {
  BLOCK,
  DRAFT,
  EXAM_ONLY,
  MARK,
  SAMPLE,
  buildPublicWorld,
  openChapters,
} from '@/lib/public-test-world';
import { loadPublicQuestion } from '@/lib/public-browse';
import { consumeGuestReveal, resolveGuestIdentity } from '@/lib/reveal/guest-limits';
import type { PracticeSource } from '@/dto/student/practice-session';
import { checkPracticeAnswer, type PracticeCaller } from './check';
import { loadPracticeHub } from './hub';
import { buildPracticeSession, type SessionCaller } from './session';

// PRD B.2 P2-S2, C.4, C.7, C.10, D.5, D.10, K.3, K.7, L.2, N.4, N.7: Practice against real PostgreSQL. The public
// world has 22 public MCQs (1..21, 25; 19..21 one passage block) and one CQ, all mapped to physics/p1/c1/
// kinetic-energy and appearing in Dhaka 2025 Physics 1st paper. Correct option = 3 everywhere.

const SECRET = 's'.repeat(40);
let mcqCode: (n: number) => string;
let cqCode: string;
let student: AuthUser;

beforeAll(async () => {
  ({ mcqCode, cqCode } = await buildPublicWorld());
  student = await makeUser(prisma, { roles: ['STUDENT'] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.guestRevealCounter.deleteMany();
  await prisma.appSetting.deleteMany();
  await openChapters();
  await prisma.mistakeEntry.deleteMany();
  await prisma.userQuestionState.deleteMany();
  await prisma.dailyActivity.deleteMany();
});

const asUser = (user: AuthUser): PracticeCaller => ({ user, guest: null, ipScopeKey: 'ip-a' });
const guest = (deviceId?: string, ipScopeKey = 'ip-a'): PracticeCaller => ({
  user: null,
  guest: deviceId ? { deviceId, newCookieValue: null } : resolveGuestIdentity(SECRET, undefined),
  ipScopeKey,
});
const ask = (n: number, selectedPosition: number, versionNo = 1) => ({
  publicCode: mcqCode(n),
  versionNo,
  selectedPosition,
});
const qid = async (n: number) =>
  (
    await prisma.question.findUniqueOrThrow({
      where: { publicCode: mcqCode(n) },
      select: { id: true },
    })
  ).id;

describe('POST /api/practice/check service: signed-in writes (D.5, D.10)', () => {
  it('a wrong answer records state, a mistake and today’s activity in one go; no answer before', async () => {
    const r = await checkPracticeAnswer(prisma, ask(1, 1), asUser(student));
    expect(r.status).toBe(200);
    if (r.status !== 200) throw new Error('unexpected');
    expect(r.body).toMatchObject({ isCorrect: false, correctPosition: 3, selectedPosition: 1 });
    expect(r.body.explanation?.conceptHtml).toContain(`${MARK}CONCEPT-1`);

    const q = await prisma.question.findUniqueOrThrow({
      where: { publicCode: mcqCode(1) },
      select: { id: true, currentVersionId: true },
    });
    const opt1 = await prisma.mcqOption.findFirstOrThrow({
      where: { questionVersionId: q.currentVersionId as string, position: 1 },
      select: { id: true },
    });
    const s = await prisma.userQuestionState.findUniqueOrThrow({
      where: { userId_questionId: { userId: student.id, questionId: q.id } },
    });
    expect(s).toMatchObject({
      attempts: 1,
      correctCount: 0,
      consecutiveCorrect: 0,
      lastWasCorrect: false,
      lastSelectedOptionId: opt1.id,
      lastVersionId: q.currentVersionId,
    });
    const m = await prisma.mistakeEntry.findUniqueOrThrow({
      where: { userId_questionId: { userId: student.id, questionId: q.id } },
    });
    expect(m).toMatchObject({ wrongCount: 1, status: 'ACTIVE', lastSource: 'PRACTICE' });
    const d = await prisma.dailyActivity.findMany({ where: { userId: student.id } });
    expect(d.map((x) => [x.answered, x.correct])).toEqual([[1, 0]]);
    expect(await prisma.guestRevealCounter.count()).toBe(0); // signed-in users use no guest budget
  });

  it('two correct answers in a row master the mistake; a wrong one resets the streak', async () => {
    const u = asUser(student);
    await checkPracticeAnswer(prisma, ask(2, 1), u); // wrong
    await checkPracticeAnswer(prisma, ask(2, 3), u); // right, streak 1
    await checkPracticeAnswer(prisma, ask(2, 4), u); // wrong again, streak 0, wrongCount 2
    await checkPracticeAnswer(prisma, ask(2, 3), u); // streak 1
    const id = await qid(2);
    const key = { userId_questionId: { userId: student.id, questionId: id } };
    expect((await prisma.mistakeEntry.findUniqueOrThrow({ where: key })).status).toBe('ACTIVE');
    await checkPracticeAnswer(prisma, ask(2, 3), u); // streak 2 -> mastered
    expect(await prisma.mistakeEntry.findUniqueOrThrow({ where: key })).toMatchObject({
      status: 'MASTERED',
      wrongCount: 2,
    });
    expect(await prisma.userQuestionState.findUniqueOrThrow({ where: key })).toMatchObject({
      attempts: 5,
      correctCount: 3,
      consecutiveCorrect: 2,
      lastWasCorrect: true,
    });
    const d = await prisma.dailyActivity.findMany({ where: { userId: student.id } });
    expect(d.map((x) => [x.answered, x.correct])).toEqual([[5, 3]]);
  });

  it('the mastery streak comes from AppSetting mistakeMasteryStreak', async () => {
    await prisma.appSetting.create({ data: { key: 'mistakeMasteryStreak', value: 1 } });
    const u = asUser(student);
    await checkPracticeAnswer(prisma, ask(3, 1), u);
    await checkPracticeAnswer(prisma, ask(3, 3), u);
    const m = await prisma.mistakeEntry.findUniqueOrThrow({
      where: { userId_questionId: { userId: student.id, questionId: await qid(3) } },
    });
    expect(m.status).toBe('MASTERED');
  });

  it('a correct first answer creates no mistake', async () => {
    await checkPracticeAnswer(prisma, ask(4, 3), asUser(student));
    expect(await prisma.mistakeEntry.count()).toBe(0);
  });

  it('DailyActivity follows the Asia/Dhaka day: 23:59 and 00:00 Dhaka are two rows', async () => {
    const u = asUser(student);
    await checkPracticeAnswer(prisma, ask(5, 3), u, new Date('2026-03-10T17:59:00Z'));
    await checkPracticeAnswer(prisma, ask(5, 1), u, new Date('2026-03-10T18:00:00Z'));
    const d = await prisma.dailyActivity.findMany({
      where: { userId: student.id },
      orderBy: { day: 'asc' },
    });
    expect(d.map((x) => [x.day.toISOString().slice(0, 10), x.answered, x.correct])).toEqual([
      ['2026-03-10', 1, 1],
      ['2026-03-11', 1, 0],
    ]);
  });

  it('concurrent checks never lose an update', async () => {
    const u = asUser(student);
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => checkPracticeAnswer(prisma, ask(6, i % 2 ? 3 : 1), u)),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
    const key = { userId_questionId: { userId: student.id, questionId: await qid(6) } };
    expect(await prisma.userQuestionState.findUniqueOrThrow({ where: key })).toMatchObject({
      attempts: 8,
      correctCount: 4,
    });
    expect((await prisma.mistakeEntry.findUniqueOrThrow({ where: key })).wrongCount).toBe(4);
    const d = await prisma.dailyActivity.findMany({ where: { userId: student.id } });
    expect(d.map((x) => [x.answered, x.correct])).toEqual([[8, 4]]);
  });
});

describe('refusals', () => {
  it('404 for draft, sample, examOnly and unknown codes; nothing is written or counted', async () => {
    for (const n of [DRAFT, SAMPLE, EXAM_ONLY]) {
      expect((await checkPracticeAnswer(prisma, ask(n, 1), asUser(student))).status).toBe(404);
      expect((await checkPracticeAnswer(prisma, ask(n, 1), guest())).status).toBe(404);
    }
    expect(
      (await checkPracticeAnswer(prisma, { ...ask(1, 1), publicCode: 'QZZZZZZ' }, guest())).status,
    ).toBe(404);
    expect(await prisma.userQuestionState.count()).toBe(0);
    expect(await prisma.guestRevealCounter.count()).toBe(0);
  });

  it('400 NOT_MCQ for a CQ, 400 BAD_OPTION for a missing position, 409 VERSION_CHANGED for a stale page', async () => {
    expect(
      await checkPracticeAnswer(
        prisma,
        { publicCode: cqCode, versionNo: 1, selectedPosition: 1 },
        asUser(student),
      ),
    ).toEqual({ status: 400, code: 'NOT_MCQ' });
    expect(await checkPracticeAnswer(prisma, ask(1, 6), asUser(student))).toEqual({
      status: 400,
      code: 'BAD_OPTION',
    });
    expect(await checkPracticeAnswer(prisma, ask(1, 1, 7), asUser(student))).toEqual({
      status: 409,
      code: 'VERSION_CHANGED',
    });
    expect(await prisma.userQuestionState.count()).toBe(0);
  });

  it('409 IN_EXAM while the user has an open attempt containing the question; nothing is recorded', async () => {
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
      where: { publicCode: mcqCode(7) },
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
    expect(await checkPracticeAnswer(prisma, ask(7, 3), asUser(student))).toEqual({
      status: 409,
      code: 'IN_EXAM',
    });
    expect(await prisma.userQuestionState.count()).toBe(0);
    expect((await checkPracticeAnswer(prisma, ask(8, 3), asUser(student))).status).toBe(200);
    const other = await makeUser(prisma, { roles: ['STUDENT'] });
    expect((await checkPracticeAnswer(prisma, ask(7, 3), asUser(other))).status).toBe(200);
    await prisma.examAttempt.update({ where: { id: attempt.id }, data: { status: 'SUBMITTED' } });
    expect((await checkPracticeAnswer(prisma, ask(7, 3), asUser(student))).status).toBe(200);
  });

  it('the integrity trigger refuses an option that is not of the recorded version', async () => {
    const [a, b] = [await qid(9), await qid(10)];
    const vA = (await prisma.question.findUniqueOrThrow({ where: { id: a } }))
      .currentVersionId as string;
    const optB = await prisma.mcqOption.findFirstOrThrow({
      where: { version: { questionId: b } },
      select: { id: true },
    });
    await expect(
      prisma.$executeRaw`
        INSERT INTO "UserQuestionState" ("userId", "questionId", "firstSeenAt", "lastSelectedOptionId", "lastVersionId", "attempts")
        VALUES (${student.id}::uuid, ${a}::uuid, now(), ${optB.id}::uuid, ${vA}::uuid, 1)`,
    ).rejects.toThrow();
  });
});

describe('guest preview (K.3: one session of up to 10 a day)', () => {
  it('10 checks per device per Dhaka day, then 429; a refused check is not counted', async () => {
    const g = guest();
    for (let i = 0; i < 10; i++)
      expect((await checkPracticeAnswer(prisma, ask(1, 3), g)).status, `#${i + 1}`).toBe(200);
    expect(await checkPracticeAnswer(prisma, ask(1, 3), g)).toEqual({
      status: 429,
      code: 'GUEST_LIMIT_REACHED',
    });
    const rows = await prisma.guestRevealCounter.findMany({
      select: { scopeType: true, count: true },
    });
    expect(rows.find((r) => r.scopeType === 'PRACTICE_DEVICE')?.count).toBe(10);
    expect(rows.find((r) => r.scopeType === 'DEVICE')).toBeUndefined();
    expect(await prisma.userQuestionState.count()).toBe(0); // nothing stored for guests
  });

  it('is a separate budget from reveals per device, but shares the IP-range ceiling', async () => {
    const g = guest();
    const deviceId = g.guest!.deviceId;
    for (let i = 0; i < 10; i++)
      await consumeGuestReveal(prisma, {
        deviceId,
        ipScopeKey: 'ip-a',
        now: new Date(),
        limits: { perDevicePerDay: 10, perIpRangePerDay: 250 },
      });
    expect((await checkPracticeAnswer(prisma, ask(1, 3), g)).status).toBe(200);

    await prisma.guestRevealCounter.deleteMany();
    await prisma.appSetting.create({ data: { key: 'guestRevealsPerIpRangePerDay', value: 3 } });
    for (let i = 0; i < 3; i++)
      expect((await checkPracticeAnswer(prisma, ask(1, 3), guest())).status).toBe(200);
    expect((await checkPracticeAnswer(prisma, ask(1, 3), guest())).status).toBe(429);
    expect((await checkPracticeAnswer(prisma, ask(1, 3), guest(undefined, 'ip-b'))).status).toBe(
      200,
    );
  });

  it('reads the per-device limit from guestPracticeQuestionsPerDay', async () => {
    await prisma.appSetting.create({ data: { key: 'guestPracticeQuestionsPerDay', value: 2 } });
    const g = guest();
    expect((await checkPracticeAnswer(prisma, ask(1, 3), g)).status).toBe(200);
    expect((await checkPracticeAnswer(prisma, ask(1, 3), g)).status).toBe(200);
    expect((await checkPracticeAnswer(prisma, ask(1, 3), g)).status).toBe(429);
  });
});

const CHAPTER: PracticeSource = {
  source: 'chapter',
  subject: 'physics',
  paper: 'p1',
  chapter: 'c1',
};
const TOPIC: PracticeSource = { ...CHAPTER, source: 'topic', topic: 'kinetic-energy' };
const PAPER: PracticeSource = {
  source: 'paper',
  body: 'dhaka',
  year: 2025,
  subject: 'physics',
  paper: 'p1',
  section: 'mcq',
};
const userCaller = (user: AuthUser): SessionCaller => ({
  user,
  guestDeviceId: null,
  ipScopeKey: 'ip-a',
});
const guestCaller = (deviceId: string | null = null): SessionCaller => ({
  user: null,
  guestDeviceId: deviceId,
  ipScopeKey: 'ip-a',
});

async function session(source: PracticeSource, seed: string | null, caller: SessionCaller) {
  const r = await buildPracticeSession(prisma, source, seed, caller);
  if (r.status !== 200) throw new Error(`session ${r.status}`);
  return r.body;
}

describe('GET /api/practice/session builder (C.4, D.3.8)', () => {
  it('public questions only, 20 per session, passage block whole and in order, no answers', async () => {
    const s = await session(CHAPTER, 'seed1', userCaller(student));
    const codes = s.items.map((i) => i.question.publicCode);
    expect(codes.length).toBeLessThanOrEqual(20);
    for (const n of [DRAFT, SAMPLE, EXAM_ONLY]) expect(codes).not.toContain(mcqCode(n));
    const block = BLOCK.map((n) => mcqCode(n));
    const at = codes.indexOf(block[0]!);
    if (at >= 0) expect(codes.slice(at, at + 3)).toEqual(block);
    else for (const b of block) expect(codes).not.toContain(b);
    expect(JSON.stringify(s)).not.toContain(MARK);
    expect(s.heading).toMatchObject({ kind: 'chapter', chapter: { slug: 'c1' }, topic: null });
  });

  it('the same seed gives the same order; the topic and board-paper sources work', async () => {
    const a = await session(CHAPTER, 'abc', userCaller(student));
    const b = await session(CHAPTER, 'abc', userCaller(student));
    expect(b.items.map((i) => i.question.publicCode)).toEqual(
      a.items.map((i) => i.question.publicCode),
    );
    expect((await session(TOPIC, 'abc', userCaller(student))).heading).toMatchObject({
      topic: { slug: 'kinetic-energy' },
    });
    const p = await session(PAPER, 'abc', userCaller(student));
    expect(p.heading).toMatchObject({ kind: 'paper', year: 2025, section: 'MCQ' });
    expect(p.items.length).toBeGreaterThan(0);
    expect(p.items.every((i) => i.question.type === 'MCQ')).toBe(true);
    expect(
      (
        await buildPracticeSession(
          prisma,
          { ...CHAPTER, chapter: 'nope' },
          null,
          userCaller(student),
        )
      ).status,
    ).toBe(404);
  });

  it('orders unseen first, then last-wrong, then the rest', async () => {
    const all = await session(CHAPTER, 'x', userCaller(student));
    // MCQs only: the world also has one CQ, which cannot be answered here, so picking it left no state row and
    // made this test fail on roughly 2 runs in 23 (public codes, and with them the seeded order, differ per run).
    const singles = all.items
      .filter((i) => !i.question.stimulus && i.question.type === 'MCQ')
      .map((i) => i.question.publicCode);
    const [right, wrong] = [singles[0]!, singles[1]!];
    await checkPracticeAnswer(
      prisma,
      { publicCode: right, versionNo: 1, selectedPosition: 3 },
      asUser(student),
    );
    await checkPracticeAnswer(
      prisma,
      { publicCode: wrong, versionNo: 1, selectedPosition: 1 },
      asUser(student),
    );
    await prisma.appSetting.create({ data: { key: 'practiceSessionSize', value: 50 } });
    const s = await session(CHAPTER, 'x', userCaller(student));
    const codes = s.items.map((i) => i.question.publicCode);
    expect(codes.length).toBe(23); // 22 MCQ + the CQ
    expect(codes.at(-1)).toBe(right);
    expect(codes.at(-2)).toBe(wrong);
  });

  it('a guest session is capped by what is left of today’s 10; a used-up day is 429', async () => {
    const g = guest();
    const deviceId = g.guest!.deviceId;
    for (let i = 0; i < 7; i++) await checkPracticeAnswer(prisma, ask(1, 3), g);
    const s = await session(CHAPTER, 'seed', guestCaller(deviceId));
    expect(s.items.length).toBeLessThanOrEqual(3);
    expect(s.items.length).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) await checkPracticeAnswer(prisma, ask(1, 3), g);
    expect(await buildPracticeSession(prisma, CHAPTER, null, guestCaller(deviceId))).toEqual({
      status: 429,
      code: 'GUEST_LIMIT_REACHED',
    });
    expect((await session(CHAPTER, null, guestCaller())).items.length).toBe(10);
  });
});

describe('Variations (C.4): public members of the same ACTIVE family', () => {
  it('lists the other public members, never examOnly or drafts; none without a family', async () => {
    const family = await prisma.questionFamily.create({
      data: { id: uuidv7(), familyKey: 'fam-test', createdById: admin.id },
    });
    const add = async (n: number, variantType: 'EXACT_REPEAT' | 'NUMBERS_CHANGED') =>
      prisma.familyMember.create({
        data: {
          id: uuidv7(),
          familyId: family.id,
          questionId: await qid(n),
          variantType,
          addedById: admin.id,
        },
      });
    await add(11, 'EXACT_REPEAT');
    await add(12, 'NUMBERS_CHANGED');
    await add(EXAM_ONLY, 'NUMBERS_CHANGED');
    await add(DRAFT, 'NUMBERS_CHANGED');

    const page = await loadPublicQuestion(prisma, mcqCode(11));
    expect(page?.variations).toEqual([
      expect.objectContaining({
        publicCode: mcqCode(12),
        type: 'MCQ',
        variantType: 'NUMBERS_CHANGED',
      }),
    ]);
    expect((await loadPublicQuestion(prisma, mcqCode(13)))?.variations).toEqual([]);

    const s = await session(CHAPTER, 'v', userCaller(student));
    const item = s.items.find((i) => i.question.publicCode === mcqCode(11));
    if (item) expect(item.variations.map((v) => v.publicCode)).toEqual([mcqCode(12)]);

    await prisma.questionFamily.update({ where: { id: family.id }, data: { status: 'ARCHIVED' } });
    expect((await loadPublicQuestion(prisma, mcqCode(11)))?.variations).toEqual([]);
  });
});

describe('STU-01 hub and N.7', () => {
  it('counts and the signed-in completion %; guests get null', async () => {
    await checkPracticeAnswer(prisma, ask(1, 3), asUser(student));
    await checkPracticeAnswer(prisma, ask(2, 1), asUser(student));
    const hub = await loadPracticeHub(prisma, student);
    const subject = hub?.subjects.find((s) => s.slug === 'physics');
    const c1 = subject?.papers[0]?.chapters.find((c) => c.slug === 'c1');
    expect(c1?.questionCount).toBe(23); // 22 MCQ + 1 CQ
    expect(c1?.completion).toBe(9); // 2 of 22 public MCQs (only MCQ checks record state)
    expect(subject?.completion).toBe(9);
    expect(subject?.papers[0]?.chapters.find((c) => c.slug === 'c2')).toMatchObject({
      questionCount: 0,
      completion: 0,
    });
    const g = await loadPracticeHub(prisma, null);
    expect(g?.signedIn).toBe(false);
    expect(g?.subjects[0]?.completion).toBeNull();
  });

  it('no answer-bearing marker in /practice or /q HTML, nor in a session payload', async () => {
    const hub = await loadPracticeHub(prisma, student);
    const h = renderToStaticMarkup(createElement(PracticeHubPageView, { data: hub! }) as never);
    expect(h).not.toContain(MARK);
    const page = await loadPublicQuestion(prisma, mcqCode(11));
    const q = renderToStaticMarkup(
      createElement(QuestionPageView, { page: page!, jsonLd: null }) as never,
    );
    expect(q).not.toContain(MARK);
    for (const src of [CHAPTER, PAPER, { ...PAPER, section: 'cq' as const }]) {
      const s = await buildPracticeSession(prisma, src, 'n7', guestCaller());
      expect(JSON.stringify(s)).not.toContain(MARK);
    }
  });
});

describe('a new version (N.4.1 #8): positions resolve against the version shown', () => {
  it('records the option of the new version, and a stale page gets VERSION_CHANGED', async () => {
    const r = await importFile(
      file([
        mcq(1, {
          publish: true,
          mappings: [mapping],
          appearances: [appearance(1)],
          options: [
            { text: '$9\\,\\text{J}$' },
            { text: '$3\\,\\text{J}$' },
            { text: '$6\\,\\text{J}$' },
            { text: '$18\\,\\text{J}$' },
          ],
          answer: { correctOption: 1, keySource: 'BOOK_KEY' },
          explanation: { tier: 1, concept: 'নতুন ধারণা', origin: 'HUMAN' },
          changeKind: 'OTHER',
          changeNote: 'options reordered',
        }),
      ]),
    );
    const bad = await prisma.importRow.findMany({
      where: { batchId: r.batchId, action: 'ERROR' },
      select: { messages: true },
    });
    expect(bad).toEqual([]);
    expect(r.batch.status).toBe('COMMITTED');
    const q = await prisma.question.findUniqueOrThrow({
      where: { publicCode: mcqCode(1) },
      select: { id: true, currentVersionId: true, currentVersion: { select: { versionNo: true } } },
    });
    const v = q.currentVersion?.versionNo ?? 0;
    expect(v).toBeGreaterThan(1);
    expect((await checkPracticeAnswer(prisma, ask(1, 3, 1), asUser(student))).status).toBe(409);
    const ok = await checkPracticeAnswer(prisma, ask(1, 1, v), asUser(student));
    expect(ok).toMatchObject({ status: 200, body: { isCorrect: true, correctPosition: 1 } });
    const s = await prisma.userQuestionState.findUniqueOrThrow({
      where: { userId_questionId: { userId: student.id, questionId: q.id } },
      select: { lastVersionId: true, lastSelectedOption: { select: { questionVersionId: true } } },
    });
    expect(s.lastVersionId).toBe(q.currentVersionId);
    expect(s.lastSelectedOption?.questionVersionId).toBe(q.currentVersionId);
  });
});

describe('roles (C.0: practice.use is every signed-in role)', () => {
  it('a teacher and a content admin can check, build a session and open the hub; their state is their own', async () => {
    for (const roles of [['TEACHER'], ['CONTENT_ADMIN']] as const) {
      const u = await makeUser(prisma, { roles: [...roles] });
      expect((await checkPracticeAnswer(prisma, ask(14, 1), asUser(u))).status, roles[0]).toBe(200);
      expect((await buildPracticeSession(prisma, CHAPTER, 'r', userCaller(u))).status).toBe(200);
      const hub = await loadPracticeHub(prisma, u);
      expect(hub?.signedIn).toBe(true);
      expect(await prisma.userQuestionState.count({ where: { userId: u.id } })).toBe(1);
    }
    expect(await prisma.userQuestionState.count({ where: { userId: student.id } })).toBe(0);
  });
});
