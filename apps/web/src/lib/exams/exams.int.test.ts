import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { grantPremiumForTests } from '@/lib/plans/test-support';
import { BLOCK, DRAFT, EXAM_ONLY, MARK, SAMPLE, buildPublicWorld } from '@/lib/public-test-world';
import { checkPracticeAnswer } from '@/lib/practice/check';
import { revealQuestion } from '@/lib/reveal/reveal';
import {
  claimDevice,
  loadAttempt,
  saveAnswers,
  startAttempt,
  submitAttempt,
  sweepExpiredAttempts,
} from './attempt';
import { createBoardPaperExam, createCustomExam } from './create';
import { loadResult, loadReview } from './result';
import type { AttemptStateDTO } from '@/dto/exam/attempt';

// PRD G.12 acceptance criteria, N.4.1 and N.7 against real PostgreSQL. The public world has 22 public MCQs (1..21 and
// 25; 19..21 one passage block) plus a draft, a sample and an examOnly question that must never enter an exam. The
// correct option is position 3 of every question.

let mcqCode: (n: number) => string;
let student: AuthUser;
let other: AuthUser;
const DEV_A = 'device-aaaaaaaa';
const DEV_B = 'device-bbbbbbbb';
const T0 = new Date('2027-01-10T04:00:00Z');
const at = (sec: number) => new Date(T0.getTime() + sec * 1000);

beforeAll(async () => {
  ({ mcqCode } = await buildPublicWorld());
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
  // AttemptItem is immutable: only the privileged rollback setting may delete it (same as wipe()).
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    await tx.attemptItem.deleteMany();
    await tx.examQuestion.deleteMany(); // examquestion_guard (0014) honours the same setting
  });
  await prisma.examAttempt.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.appSetting.deleteMany();
  await prisma.mistakeEntry.deleteMany();
  await prisma.userQuestionState.deleteMany();
  await prisma.dailyActivity.deleteMany();
});

interface Custom {
  subject: string;
  paper: string;
  chapters: string[];
  count: number;
  durationMinutes: number;
  negativeMarks: 0 | 0.25 | 0.5;
}
const CUSTOM: Custom = {
  subject: 'physics',
  paper: 'p1',
  chapters: ['c1'],
  count: 10,
  durationMinutes: 20,
  negativeMarks: 0,
};

async function newExam(user = student, over: Partial<Custom> = {}) {
  const r = await createCustomExam(prisma, user, { ...CUSTOM, ...over }, T0);
  if (r.status !== 201) throw new Error(`create failed ${JSON.stringify(r)}`);
  return r.body;
}
async function begin(user = student, device = DEV_A, over: Partial<Custom> = {}, now = T0) {
  const { examId } = await newExam(user, over);
  const s = await startAttempt(prisma, user, { examId, deviceId: device }, null, now);
  if (s.status !== 200) throw new Error(`start failed ${JSON.stringify(s)}`);
  return { examId, attemptId: s.body.attemptId };
}
async function state(
  attemptId: string,
  user = student,
  device = DEV_A,
  now = T0,
): Promise<AttemptStateDTO> {
  const r = await loadAttempt(prisma, user, attemptId, device, now);
  if (r.status !== 200 || r.body.kind !== 'IN_PROGRESS')
    throw new Error(`load ${JSON.stringify(r)}`);
  return r.body;
}
/** The option key whose printed position is `position` for an item (test-side lookup of the server snapshot). */
async function keyAt(itemId: string, position: number): Promise<string> {
  const item = await prisma.attemptItem.findUniqueOrThrow({
    where: { id: itemId },
    select: { optionOrder: true, questionVersionId: true },
  });
  const opt = await prisma.mcqOption.findFirstOrThrow({
    where: { questionVersionId: item.questionVersionId, position },
    select: { id: true },
  });
  return `k${item.optionOrder.indexOf(opt.id) + 1}`;
}
const entry = (itemId: string, optionKey: string | null, seq: number, atMs = T0.getTime()) => ({
  itemId,
  optionKey,
  seq,
  adjustedAnsweredAt: atMs,
});
const save = (
  attemptId: string,
  entries: ReturnType<typeof entry>[],
  o: { user?: AuthUser; device?: string; epoch?: number; now?: Date } = {},
) =>
  saveAnswers(
    prisma,
    o.user ?? student,
    attemptId,
    { deviceId: o.device ?? DEV_A, leaseEpoch: o.epoch ?? 1, entries },
    o.now ?? at(60),
  );
const submit = (
  attemptId: string,
  o: {
    device?: string;
    epoch?: number;
    now?: Date;
    reason?: 'USER' | 'TIMER';
    entries?: ReturnType<typeof entry>[];
  } = {},
) =>
  submitAttempt(
    prisma,
    student,
    attemptId,
    {
      deviceId: o.device ?? DEV_A,
      leaseEpoch: o.epoch ?? 1,
      idempotencyKey: '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee',
      reason: o.reason ?? 'USER',
      entries: o.entries ?? [],
    },
    o.now ?? at(120),
  );

describe('custom exam creation (PRD C.9, G.10, D.3.1)', () => {
  it('pins current versions, only public MCQs, one exam row per request, private to the student', async () => {
    const { examId, questionCount } = await newExam();
    expect(questionCount).toBeGreaterThanOrEqual(10);
    const exam = await prisma.exam.findUniqueOrThrow({
      where: { id: examId },
      include: { questions: { include: { question: true } } },
    });
    expect(exam).toMatchObject({
      kind: 'CUSTOM',
      ownerType: 'STUDENT',
      ranked: false,
      status: 'PUBLISHED',
    });
    expect(exam.createdById).toBe(student.id);
    const codes = exam.questions.map((q) => q.question.publicCode);
    for (const bad of [DRAFT, SAMPLE, EXAM_ONLY]) expect(codes).not.toContain(mcqCode(bad));
    for (const q of exam.questions) expect(q.questionVersionId).toBe(q.question.currentVersionId);
  });

  it('a passage block is whole or absent, in stimulusOrder, at every count', async () => {
    for (const count of [10, 11, 12, 13, 14, 15, 18, 20]) {
      const { examId } = await newExam(student, { count });
      const qs = await prisma.examQuestion.findMany({
        where: { examId },
        orderBy: { position: 'asc' },
        select: { question: { select: { publicCode: true, stimulusOrder: true } } },
      });
      const blockCodes = BLOCK.map(mcqCode);
      const inBlock = qs.filter((q) => blockCodes.includes(q.question.publicCode));
      expect([0, 3]).toContain(inBlock.length);
      if (inBlock.length === 3) {
        const idx = qs.findIndex((q) => q.question.publicCode === blockCodes[0]);
        expect(qs.slice(idx, idx + 3).map((q) => q.question.publicCode)).toEqual(blockCodes);
      }
      expect(qs.length).toBeLessThanOrEqual(count + 2);
    }
  });

  it('a pool smaller than requested is POOL_TOO_SMALL with the real count', async () => {
    const r = await createCustomExam(
      prisma,
      student,
      { ...CUSTOM, chapters: ['c1'], count: 60 },
      T0,
    );
    expect(r).toMatchObject({ status: 422, code: 'POOL_TOO_SMALL', available: 22 });
  });

  it('guests get 401; unknown chapters 404', async () => {
    expect((await createCustomExam(prisma, null, { ...CUSTOM, chapters: ['c1'] }, T0)).status).toBe(
      401,
    );
    expect(
      (await createCustomExam(prisma, student, { ...CUSTOM, chapters: ['c99'] }, T0)).status,
    ).toBe(404);
  });

  it('board paper exam: printed order, whole paper, options in printed order', async () => {
    const r = await createBoardPaperExam(
      prisma,
      student,
      {
        body: 'dhaka',
        year: 2025,
        subject: 'physics',
        paper: 'p1',
        section: 'mcq',
        negativeMarks: 0,
      },
      T0,
    );
    if (r.status !== 201) throw new Error(JSON.stringify(r));
    expect(r.body.questionCount).toBe(22);
    const exam = await prisma.exam.findUniqueOrThrow({ where: { id: r.body.examId } });
    expect(exam).toMatchObject({
      kind: 'BOARD_PAPER',
      shuffleQuestions: false,
      shuffleOptions: false,
    });
    expect(exam.examSourceId).not.toBeNull();
    const s = await startAttempt(prisma, student, { examId: exam.id, deviceId: DEV_A }, null, T0);
    if (s.status !== 200) throw new Error('start');
    const st = await state(s.body.attemptId);
    expect(st.items.map((i) => i.position)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
  });
});

describe('start attempt: the snapshot (PRD D.6, G.1, G.2, G.4)', () => {
  it('copies the pinned versions, option order, marks; deadline = start + duration; lease epoch 1', async () => {
    const { attemptId, examId } = await begin();
    const a = await prisma.examAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: { items: true, events: true },
    });
    expect(a).toMatchObject({
      status: 'IN_PROGRESS',
      attemptNo: 1,
      leaseEpoch: 1,
      activeDeviceId: DEV_A,
    });
    expect(a.deadlineAt.getTime() - a.startedAt.getTime()).toBe(20 * 60_000);
    expect(a.events.map((e) => e.type)).toEqual(['START']);
    const eq = await prisma.examQuestion.findMany({ where: { examId } });
    expect(a.items).toHaveLength(eq.length);
    for (const it of a.items) {
      const pinned = eq.find((q) => q.questionId === it.questionId);
      expect(it.questionVersionId).toBe(pinned?.questionVersionId);
      expect(it.optionOrder).toHaveLength(4);
    }
  });

  it('keeps the stimulus block contiguous and in order in every shuffled attempt', async () => {
    const blockCodes = BLOCK.map(mcqCode);
    // Twelve starts in a day is past the Free allowance (3 a day, PRD I.2), so this student is on Premium.
    await grantPremiumForTests(prisma, student.id, {
      startsAt: new Date(T0.getTime() - 86_400_000),
    });
    for (let i = 0; i < 12; i++) {
      const { attemptId } = await begin(student, DEV_A, { count: 20 });
      const items = await prisma.attemptItem.findMany({
        where: { attemptId },
        orderBy: { position: 'asc' },
        select: { question: { select: { publicCode: true } } },
      });
      const codes = items.map((x) => x.question.publicCode);
      const first = codes.indexOf(blockCodes[0] as string);
      if (first >= 0) expect(codes.slice(first, first + 3)).toEqual(blockCodes);
      await prisma.examAttempt.update({ where: { id: attemptId }, data: { status: 'VOIDED' } });
    }
    await prisma.entitlement.deleteMany({ where: { userId: student.id } });
  });

  it('Premium fair use (P2-S10a): the daily start cap is a neutral 429, per Dhaka day, Premium only, staff exempt', async () => {
    await prisma.appSetting.create({ data: { key: 'premiumDailyExamFairUseCap', value: 3 } });
    await grantPremiumForTests(prisma, student.id, {
      startsAt: new Date(T0.getTime() - 86_400_000),
    });
    const tryStart = async (user: AuthUser, now: Date) => {
      const { examId } = await newExam(user);
      return startAttempt(prisma, user, { examId, deviceId: DEV_A }, null, now);
    };
    for (let i = 0; i < 3; i++)
      expect((await tryStart(student, at(i))).status, `start ${i}`).toBe(200);
    // the refusal says nothing about a number or a plan: it is the same shape as any rate limit
    expect(await tryStart(student, at(10))).toEqual({ status: 429, code: 'RATE_LIMITED' });
    expect(
      await prisma.examAttempt.count({ where: { userId: student.id } }),
      'a refused start creates no attempt',
    ).toBe(3);
    // an open attempt resumed is not a new start
    const open = await prisma.examAttempt.findFirstOrThrow({ where: { userId: student.id } });
    expect(
      await startAttempt(prisma, student, { examId: open.examId, deviceId: DEV_B }, null, at(11)),
    ).toMatchObject({ status: 200, body: { resumed: true } });
    // the next Dhaka day starts over
    const tomorrow = new Date(T0.getTime() + 24 * 3_600_000);
    expect((await tryStart(student, tomorrow)).status).toBe(200);

    // Free students are bound by their plan (3 a day), never by the Premium cap, and staff are exempt from it
    await prisma.appSetting.update({
      where: { key: 'premiumDailyExamFairUseCap' },
      data: { value: 1 },
    });
    const staff = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
    for (let i = 0; i < 3; i++)
      expect((await tryStart(staff, at(20 + i))).status, `staff ${i}`).toBe(200);
    const free = await makeUser(prisma, { roles: ['STUDENT'] });
    for (let i = 0; i < 2; i++)
      expect((await tryStart(free, at(30 + i))).status, `free ${i}`).toBe(200);
    await prisma.entitlement.deleteMany({ where: { userId: student.id } });
  });

  it('AttemptItem is immutable (DB trigger): update and delete fail', async () => {
    const { attemptId } = await begin();
    const item = await prisma.attemptItem.findFirstOrThrow({ where: { attemptId } });
    await expect(
      prisma.attemptItem.update({ where: { id: item.id }, data: { position: 99 } }),
    ).rejects.toThrow(/immutable/);
    await expect(prisma.attemptItem.delete({ where: { id: item.id } })).rejects.toThrow(
      /immutable/,
    );
  });

  it('a second start of the same exam resumes the open attempt (one open attempt per exam)', async () => {
    const { examId, attemptId } = await begin();
    const again = await startAttempt(prisma, student, { examId, deviceId: DEV_B }, null, at(5));
    expect(again).toMatchObject({ status: 200, body: { attemptId, resumed: true } });
    const [x, y] = await Promise.all([
      startAttempt(prisma, student, { examId, deviceId: DEV_A }, null, at(6)),
      startAttempt(prisma, student, { examId, deviceId: DEV_B }, null, at(6)),
    ]);
    expect(x.status === 200 && y.status === 200 && x.body.attemptId === y.body.attemptId).toBe(
      true,
    );
    expect(await prisma.examAttempt.count({ where: { examId } })).toBe(1);
  });

  it('another student cannot start or read it', async () => {
    const { examId, attemptId } = await begin();
    expect((await startAttempt(prisma, other, { examId, deviceId: DEV_A }, null, T0)).status).toBe(
      404,
    );
    expect((await loadAttempt(prisma, other, attemptId, DEV_A, T0)).status).toBe(403);
    expect((await loadAttempt(prisma, null, attemptId, DEV_A, T0)).status).toBe(401);
  });
});

describe('zero leak while IN_PROGRESS (PRD G.9, N.7)', () => {
  it('the attempt response carries no option id, key, correctness or explanation, only k-keys', async () => {
    const { attemptId } = await begin(student, DEV_A, { count: 12 });
    const st = await state(attemptId);
    const json = JSON.stringify(st);

    const optionIds = (await prisma.mcqOption.findMany({ select: { id: true } })).map((o) => o.id);
    for (const id of optionIds) expect(json).not.toContain(id);
    const keyIds = (await prisma.mcqAnswerKey.findMany({ select: { correctOptionId: true } })).map(
      (k) => k.correctOptionId,
    );
    for (const id of keyIds) expect(json).not.toContain(id);
    expect(json).not.toContain(MARK); // every explanation / option-note string of the world starts with GOLD-
    expect(json).not.toMatch(
      /"(correct\w*|isCorrect|answer\w*|explanation\w*|awardedMarks|optionOrder)"/i,
    );
    for (const item of st.items) {
      expect(item.options.map((o) => o.key)).toEqual(['k1', 'k2', 'k3', 'k4']);
      expect(Object.keys(item).sort()).toEqual(
        [
          'itemId',
          'language',
          'marks',
          'mcqFormat',
          'negativeMarks',
          'options',
          'position',
          'stemHtml',
          'stimulus',
        ].sort(),
      );
    }
    // The next responses (save ack) are equally clean.
    const first = st.items[0];
    if (!first) throw new Error('no item');
    const r = await save(attemptId, [entry(first.itemId, 'k3', 1)]);
    expect(JSON.stringify(r)).not.toMatch(/correct|isCorrect|explanation|awarded/i);
  });

  it('409 IN_EXAM on reveal and practice check for a question inside the open attempt', async () => {
    const { attemptId } = await begin(student, DEV_A, { count: 12 });
    const items = await prisma.attemptItem.findMany({
      where: { attemptId },
      select: { question: { select: { publicCode: true } } },
    });
    const code = items[0]?.question.publicCode as string;
    expect(
      await revealQuestion(prisma, code, { user: student, guest: null, ipScopeKey: 'ip' }),
    ).toMatchObject({
      status: 409,
      code: 'IN_EXAM',
    });
    expect(
      await checkPracticeAnswer(
        prisma,
        { publicCode: code, versionNo: 1, selectedPosition: 3 },
        {
          user: student,
          guest: null,
          ipScopeKey: 'ip',
        },
      ),
    ).toMatchObject({ status: 409, code: 'IN_EXAM' });
    // Another student is not locked out.
    expect(
      (await revealQuestion(prisma, code, { user: other, guest: null, ipScopeKey: 'ip' })).status,
    ).toBe(200);
    // After submission the lock ends.
    await submit(attemptId);
    expect(
      (await revealQuestion(prisma, code, { user: student, guest: null, ipScopeKey: 'ip' })).status,
    ).toBe(200);
  });

  it('result and review refuse while the attempt is open', async () => {
    const { attemptId } = await begin();
    expect(await loadResult(prisma, student, attemptId)).toMatchObject({
      status: 409,
      code: 'NOT_FINISHED',
    });
    expect(await loadReview(prisma, student, attemptId, { after: 0, limit: 50 })).toMatchObject({
      status: 409,
      code: 'NOT_FINISHED',
    });
  });
});

describe('save answers: seq guard and idempotency (PRD G.6)', () => {
  it('upserts by option key, ignores stale and repeated entries, acknowledges the highest seq', async () => {
    const { attemptId } = await begin();
    const st = await state(attemptId);
    const [a, b] = st.items;
    if (!a || !b) throw new Error('items');
    const r1 = await save(attemptId, [entry(a.itemId, 'k1', 1), entry(b.itemId, 'k2', 2)]);
    expect(r1).toMatchObject({
      status: 200,
      body: { ackSeq: 2, status: 'IN_PROGRESS', rejected: [] },
    });
    // a stale seq changes nothing, a newer one wins, repeats are harmless
    await save(attemptId, [entry(a.itemId, 'k4', 1)]);
    await save(attemptId, [entry(a.itemId, 'k3', 3)]);
    await save(attemptId, [entry(a.itemId, 'k3', 3)]);
    await save(attemptId, [entry(a.itemId, 'k3', 3)]);
    const again = await state(attemptId);
    expect(again.saved.find((s) => s.itemId === a.itemId)?.optionKey).toBe('k3');
    expect(again.saved.find((s) => s.itemId === b.itemId)?.optionKey).toBe('k2');
    expect(again.ackSeq).toBe(3);
    // clearing is an entry like any other
    await save(attemptId, [entry(b.itemId, null, 4)]);
    expect((await state(attemptId)).saved.find((s) => s.itemId === b.itemId)?.optionKey).toBeNull();
  });

  it('bad item or key is rejected per entry; the rest still apply', async () => {
    const { attemptId } = await begin();
    const first = (await state(attemptId)).items[0];
    if (!first) throw new Error('item');
    const r = await save(attemptId, [
      entry(first.itemId, 'k2', 1),
      entry(first.itemId.replace(/.$/, first.itemId.endsWith('0') ? '1' : '0'), 'k1', 2),
      entry(first.itemId, 'k9' as 'k1', 3),
    ]);
    // the highest seq per item wins within a batch, so k9 (seq 3) is the candidate for the first item
    if (r.status !== 200) throw new Error('save');
    expect(r.body.rejected.map((x) => x.code).sort()).toEqual(['BAD_ITEM', 'BAD_KEY']);
    expect(r.body.ackSeq).toBe(3);
  });

  it('a database option id is never accepted as a key', async () => {
    const { attemptId } = await begin();
    const first = (await state(attemptId)).items[0];
    if (!first) throw new Error('item');
    const item = await prisma.attemptItem.findUniqueOrThrow({
      where: { id: first.itemId },
      select: { optionOrder: true },
    });
    const r = await save(attemptId, [entry(first.itemId, item.optionOrder[0] as string, 1)]);
    // zod would reject at the route; the service treats anything not k1..k6 as BAD_KEY
    expect(r).toMatchObject({ status: 200, body: { rejected: [{ code: 'BAD_KEY' }] } });
  });
});

describe('Single Active Device Lease (PRD G.7.1, G.12 #5a)', () => {
  it('a second device sees OTHER_DEVICE_ACTIVE, claims atomically, and the first gets 409 DEVICE_SUPERSEDED', async () => {
    const { attemptId } = await begin();
    const first = (await state(attemptId)).items[0];
    if (!first) throw new Error('item');
    await save(attemptId, [entry(first.itemId, 'k2', 1)]);

    const peek = await state(attemptId, student, DEV_B);
    expect(peek.deviceStatus).toBe('OTHER_DEVICE_ACTIVE');
    expect(peek.leaseEpoch).toBe(1);

    const claim = await claimDevice(prisma, student, attemptId, DEV_B, at(90));
    if (claim.status !== 200 || claim.body.kind !== 'IN_PROGRESS') throw new Error('claim');
    expect(claim.body).toMatchObject({ deviceStatus: 'ACTIVE', leaseEpoch: 2 });
    // answers accepted before the switch are preserved and delivered to the new device
    expect(claim.body.saved.find((s) => s.itemId === first.itemId)?.optionKey).toBe('k2');

    // the old device: stale epoch AND stale device id
    expect(
      await save(attemptId, [entry(first.itemId, 'k4', 9)], {
        device: DEV_A,
        epoch: 1,
        now: at(95),
      }),
    ).toMatchObject({
      status: 409,
      code: 'DEVICE_SUPERSEDED',
    });
    expect(
      await save(attemptId, [entry(first.itemId, 'k4', 9)], {
        device: DEV_A,
        epoch: 2,
        now: at(95),
      }),
    ).toMatchObject({
      status: 409,
    });
    // ...even with the new epoch number but the wrong device the write is refused; nothing was written
    expect(
      (await state(attemptId, student, DEV_B)).saved.find((s) => s.itemId === first.itemId)
        ?.optionKey,
    ).toBe('k2');
    expect(await submit(attemptId, { device: DEV_A, epoch: 1, now: at(100) })).toMatchObject({
      status: 409,
      code: 'DEVICE_SUPERSEDED',
    });
    // the new device writes with a fresh seq counter from 1
    expect(
      await save(attemptId, [entry(first.itemId, 'k3', 1)], {
        device: DEV_B,
        epoch: 2,
        now: at(100),
      }),
    ).toMatchObject({ status: 200 });
    const events = (await prisma.attemptEvent.findMany({ where: { attemptId } })).map(
      (e) => e.type,
    );
    expect(events).toContain('DEVICE_CLAIMED');
    expect(events.filter((t) => t === 'DEVICE_SUPERSEDED_WRITE')).toHaveLength(3);
  });

  it('concurrent claims each bump the epoch once; the last one holds the lease', async () => {
    const { attemptId } = await begin();
    await Promise.all([
      claimDevice(prisma, student, attemptId, DEV_B, at(10)),
      claimDevice(prisma, student, attemptId, 'device-cccccccc', at(10)),
    ]);
    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(a.leaseEpoch).toBe(3);
  });

  it('only the owner can claim', async () => {
    const { attemptId } = await begin();
    expect((await claimDevice(prisma, other, attemptId, DEV_B, at(1))).status).toBe(403);
  });
});

describe('submit and scoring (PRD D.6, G.11, G.12 #5)', () => {
  it('scores marks, negative marks, counts; one result however many submits; student state moves once', async () => {
    const { attemptId } = await begin(student, DEV_A, { negativeMarks: 0.25, count: 10 });
    const st = await state(attemptId);
    const items = st.items;
    // 4 correct, 3 wrong, rest unanswered
    const entries: ReturnType<typeof entry>[] = [];
    let seq = 1;
    for (const [i, it] of items.entries()) {
      if (i < 4) entries.push(entry(it.itemId, await keyAt(it.itemId, 3), seq++));
      else if (i < 7) entries.push(entry(it.itemId, await keyAt(it.itemId, 1), seq++));
    }
    expect((await save(attemptId, entries)).status).toBe(200);

    const s1 = await submit(attemptId, { now: at(300) });
    expect(s1).toMatchObject({ status: 200, body: { status: 'SUBMITTED' } });
    const s2 = await submit(attemptId, { now: at(301) });
    const s3 = await submit(attemptId, { now: at(302) });
    expect(s2).toMatchObject({ status: 200, body: { status: 'SUBMITTED' } });
    expect(s3.status).toBe(200);

    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(a).toMatchObject({
      status: 'SUBMITTED',
      correctCount: 4,
      wrongCount: 3,
      unansweredCount: 3,
      submitSource: 'USER',
    });
    expect(Number(a.scoreTotal)).toBe(4 - 0.75);
    expect(a.finalizedAt).not.toBeNull();

    const states = await prisma.userQuestionState.findMany({ where: { userId: student.id } });
    expect(states).toHaveLength(7);
    expect(states.every((s) => s.attempts === 1)).toBe(true);
    expect(states.filter((s) => s.lastWasCorrect === true)).toHaveLength(4);
    const mistakes = await prisma.mistakeEntry.findMany({ where: { userId: student.id } });
    expect(mistakes).toHaveLength(3);
    expect(
      mistakes.every((m) => m.wrongCount === 1 && m.lastSource === 'EXAM' && m.status === 'ACTIVE'),
    ).toBe(true);
    const day = await prisma.dailyActivity.findMany({ where: { userId: student.id } });
    expect(day).toHaveLength(1);
    expect(day[0]).toMatchObject({ answered: 7, correct: 4 });
    expect(day[0]?.examMinutes).toBe(5); // 300 s

    const res = await loadResult(prisma, student, attemptId, at(400));
    if (res.status !== 200 || res.body.state !== 'READY') throw new Error('result');
    expect(res.body).toMatchObject({
      scoreTotal: 3.25,
      maxScore: 10,
      correctCount: 4,
      wrongCount: 3,
      unansweredCount: 3,
      negativeTotal: 0.75,
      mayUpdate: false,
    });
    expect(res.body.chapters[0]).toMatchObject({ total: 10, correct: 4 });
  });

  it('final queue entries in the submit request are applied before scoring', async () => {
    const { attemptId } = await begin();
    const it = (await state(attemptId)).items[0];
    if (!it) throw new Error('item');
    await submit(attemptId, { entries: [entry(it.itemId, await keyAt(it.itemId, 3), 1)] });
    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(a.correctCount).toBe(1);
  });

  it('a total below zero is floored at 0 unless the exam allows it', async () => {
    const { attemptId } = await begin(student, DEV_A, { negativeMarks: 0.5 });
    const it = (await state(attemptId)).items[0];
    if (!it) throw new Error('item');
    await submit(attemptId, { entries: [entry(it.itemId, await keyAt(it.itemId, 1), 1)] });
    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(Number(a.scoreTotal)).toBe(0);
    expect(a.wrongCount).toBe(1);
  });

  it('review: keys, explanations and correction notices only after submission', async () => {
    const { attemptId } = await begin(student, DEV_A, { count: 10 });
    const it = (await state(attemptId)).items[0];
    if (!it) throw new Error('item');
    await submit(attemptId, { entries: [entry(it.itemId, await keyAt(it.itemId, 1), 1)] });
    const rv = await loadReview(prisma, student, attemptId, { after: 0, limit: 50 });
    if (rv.status !== 200) throw new Error(JSON.stringify(rv));
    const first = rv.body.items[0];
    expect(first).toMatchObject({ isCorrect: false });
    expect(first?.correctIndex).toBeGreaterThan(0);
    expect(first?.explanation?.conceptHtml).toContain(`${MARK}CONCEPT`);
    expect(rv.body.items.length).toBe(10);
    expect(rv.body.nextAfter).toBeNull();
    expect((await loadReview(prisma, other, attemptId, { after: 0, limit: 50 })).status).toBe(403);
  });
});

describe('deadline, grace and sweeper (PRD G.8, G.12 #2-#4)', () => {
  it('auto-submits an expired attempt with what was saved; EXPIRED_EMPTY when nothing was', async () => {
    const full = await begin(student, DEV_A, {}, T0);
    const empty = await begin(other, DEV_A, {}, T0);
    const it = (await state(full.attemptId)).items[0];
    if (!it) throw new Error('item');
    await save(full.attemptId, [entry(it.itemId, await keyAt(it.itemId, 3), 1)], { now: at(100) });
    // before deadline + grace nothing happens
    expect(await sweepExpiredAttempts(prisma, at(20 * 60 + 29))).toMatchObject({
      autoSubmitted: 0,
    });
    const r = await sweepExpiredAttempts(prisma, at(20 * 60 + 31));
    expect(r.autoSubmitted).toBe(2);
    const a1 = await prisma.examAttempt.findUniqueOrThrow({ where: { id: full.attemptId } });
    const a2 = await prisma.examAttempt.findUniqueOrThrow({ where: { id: empty.attemptId } });
    expect(a1).toMatchObject({
      status: 'AUTO_SUBMITTED',
      submitSource: 'AUTO_SERVER_SWEEP',
      correctCount: 1,
    });
    expect(a2).toMatchObject({
      status: 'EXPIRED_EMPTY',
      scoreTotal: expect.anything(),
      correctCount: 0,
    });
    // running the sweeper again does nothing (idempotent)
    expect(await sweepExpiredAttempts(prisma, at(20 * 60 + 40))).toMatchObject({
      autoSubmitted: 0,
    });
  });

  it('ranked attempts are strict: late entries are rejected and logged, and finalized at once', async () => {
    const { attemptId, examId } = await begin();
    await prisma.exam.update({ where: { id: examId }, data: { ranked: true } });
    const it = (await state(attemptId)).items[0];
    if (!it) throw new Error('item');
    await save(attemptId, [entry(it.itemId, await keyAt(it.itemId, 3), 1)], { now: at(100) });
    await sweepExpiredAttempts(prisma, at(20 * 60 + 31));
    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(a).toMatchObject({ status: 'AUTO_SUBMITTED', correctCount: 1 });
    expect(a.finalizedAt).not.toBeNull();
    const it2 = (
      await prisma.attemptItem.findFirstOrThrow({ where: { attemptId, id: { not: it.itemId } } })
    ).id;
    const late = await save(attemptId, [entry(it2, await keyAt(it2, 3), 2, at(10).getTime())], {
      now: at(20 * 60 + 60),
    });
    expect(late).toMatchObject({
      status: 200,
      body: { status: 'AUTO_SUBMITTED', rejected: [{ code: 'LATE' }] },
    });
    expect(
      (await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } })).correctCount,
    ).toBe(1);
    expect(
      (await prisma.attemptEvent.findMany({ where: { attemptId } })).map((e) => e.type),
    ).toContain('LATE_REJECTED');
  });

  it('unranked late sync: EXPIRED_EMPTY becomes AUTO_SUBMITTED, a wrong phone clock does not matter, the same batch x3 scores once', async () => {
    const { attemptId } = await begin();
    const items = (await state(attemptId)).items;
    const [i1, i2, i3] = items;
    if (!i1 || !i2 || !i3) throw new Error('items');
    // offline for the whole exam: the sweeper settles it empty
    await sweepExpiredAttempts(prisma, at(20 * 60 + 31));
    let a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(a.status).toBe('EXPIRED_EMPTY');
    expect(a.finalizedAt).toBeNull();

    // reconnect 5 minutes after the deadline. Answers were given before it; the phone clock is an hour fast but
    // adjustedAnsweredAt is already corrected, so they are before the deadline. The third entry was made after it.
    const batch = [
      entry(i1.itemId, await keyAt(i1.itemId, 3), 1, at(100).getTime()),
      entry(i2.itemId, await keyAt(i2.itemId, 1), 2, at(200).getTime()),
      entry(i3.itemId, await keyAt(i3.itemId, 3), 3, at(20 * 60 + 100).getTime()),
    ];
    const now = at(20 * 60 + 300);
    const r1 = await save(attemptId, batch, { now });
    expect(r1).toMatchObject({
      status: 200,
      body: { status: 'AUTO_SUBMITTED', rejected: [{ code: 'LATE' }] },
    });
    await save(attemptId, batch, { now: at(20 * 60 + 301) });
    await save(attemptId, batch, { now: at(20 * 60 + 302) });

    a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(a).toMatchObject({
      status: 'AUTO_SUBMITTED',
      lateSyncApplied: true,
      correctCount: 1,
      wrongCount: 1,
      unansweredCount: a.unansweredCount,
    });
    const states = await prisma.userQuestionState.findMany({ where: { userId: student.id } });
    expect(states).toHaveLength(2);
    expect(states.every((s) => s.attempts === 1)).toBe(true);
    expect(await prisma.mistakeEntry.findMany({ where: { userId: student.id } })).toMatchObject([
      { wrongCount: 1 },
    ]);
    const day = await prisma.dailyActivity.findFirstOrThrow({ where: { userId: student.id } });
    expect(day).toMatchObject({ answered: 2, correct: 1 });
    const events = (await prisma.attemptEvent.findMany({ where: { attemptId } })).map(
      (e) => e.type,
    );
    expect(events.filter((t) => t === 'LATE_APPLIED')).toHaveLength(1);

    // the result page says it may still update
    const res = await loadResult(prisma, student, attemptId, now);
    if (res.status !== 200 || res.body.state !== 'READY') throw new Error('result');
    expect(res.body).toMatchObject({ lateSyncApplied: true, mayUpdate: true });

    // after the window the sweeper finalizes; later entries are rejected and the attempt never reopens
    const sw = await sweepExpiredAttempts(prisma, at(20 * 60 + 15 * 60 + 5));
    expect(sw.finalized).toBe(1);
    const closed = await save(
      attemptId,
      [entry(i3.itemId, await keyAt(i3.itemId, 3), 4, at(300).getTime())],
      { now: at(20 * 60 + 15 * 60 + 10) },
    );
    expect(closed).toMatchObject({
      status: 200,
      body: { status: 'AUTO_SUBMITTED', rejected: [{ code: 'LATE' }] },
    });
    expect(
      (await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } })).correctCount,
    ).toBe(1);
  });

  it('an answer changed by a late sync moves student state by the difference only', async () => {
    const { attemptId } = await begin();
    const [i1] = (await state(attemptId)).items;
    if (!i1) throw new Error('item');
    await save(attemptId, [entry(i1.itemId, await keyAt(i1.itemId, 1), 1)], { now: at(100) }); // wrong
    await sweepExpiredAttempts(prisma, at(20 * 60 + 31));
    expect(await prisma.mistakeEntry.count({ where: { userId: student.id } })).toBe(1);
    await save(attemptId, [entry(i1.itemId, await keyAt(i1.itemId, 3), 2, at(110).getTime())], {
      now: at(20 * 60 + 100),
    });
    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(a).toMatchObject({ correctCount: 1, wrongCount: 0 });
    const q = await prisma.userQuestionState.findFirstOrThrow({ where: { userId: student.id } });
    expect(q).toMatchObject({ attempts: 1, correctCount: 1, lastWasCorrect: true });
    expect(
      await prisma.mistakeEntry.findFirstOrThrow({ where: { userId: student.id } }),
    ).toMatchObject({ wrongCount: 1, status: 'REMOVED' });
  });

  it('a save after deadline + grace on an open attempt settles it first (no sweeper needed)', async () => {
    const { attemptId } = await begin();
    const it = (await state(attemptId)).items[0];
    if (!it) throw new Error('item');
    const r = await save(
      attemptId,
      [entry(it.itemId, await keyAt(it.itemId, 1), 1, at(10).getTime())],
      {
        now: at(20 * 60 + 100),
      },
    );
    expect(r).toMatchObject({ status: 200, body: { status: 'AUTO_SUBMITTED' } });
    expect(
      (await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } })).wrongCount,
    ).toBe(1);
  });

  it('claim is refused after deadline + grace', async () => {
    const { attemptId } = await begin();
    const r = await claimDevice(prisma, student, attemptId, DEV_B, at(20 * 60 + 100));
    expect(r.status === 200 && r.body.kind === 'FINISHED').toBe(true);
    expect(
      (await prisma.examAttempt.findUniqueOrThrow({ where: { id: attemptId } })).leaseEpoch,
    ).toBe(1);
  });
});

describe('server-authoritative time (PRD G.4, G.12 #6)', () => {
  it('serverNow and deadlineAt come from the server; a client clock cannot change them', async () => {
    const { attemptId } = await begin();
    const a = await state(attemptId, student, DEV_A, at(30));
    expect(a.serverNow).toBe(at(30).toISOString());
    expect(a.deadlineAt).toBe(at(20 * 60).toISOString());
  });
  it('windowEndAt caps the deadline', async () => {
    const { examId } = await newExam();
    await prisma.exam.update({ where: { id: examId }, data: { windowEndAt: at(5 * 60) } });
    const s = await startAttempt(prisma, student, { examId, deviceId: DEV_A }, null, T0);
    if (s.status !== 200) throw new Error('start');
    expect((await state(s.body.attemptId)).deadlineAt).toBe(at(5 * 60).toISOString());
  });
});
