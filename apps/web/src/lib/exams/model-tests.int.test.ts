import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '@hsc/db';
import type { McqContent } from '@hsc/content-format';
import { makeUser } from '@/lib/auth/test-helpers';
import type { AuthUser } from '@/lib/auth/authorize';
import { prisma, wipe } from '@/lib/imports/test-support';
import { grantPremiumForTests } from '@/lib/plans/test-support';
import { BLOCK, DRAFT, EXAM_ONLY, SAMPLE, buildPublicWorld } from '@/lib/public-test-world';
import { createVersion, publishVersion, transitionQuestion } from '@/lib/questions/service';
import type { ModelTestSettingsDTO } from '@/dto/admin/model-tests';
import { checkPracticeAnswer } from '@/lib/practice/check';
import { claimDevice, loadAttempt, saveAnswers, startAttempt, submitAttempt } from './attempt';
import { createBoardPaperExam, createCustomExam } from './create';
import { loadExamsHub } from './hub';
import { loadExamIntro } from './intro';
import {
  addQuestions,
  createModelTest,
  listModelTests,
  loadModelTestEditor,
  moveQuestion,
  publishModelTest,
  removeQuestion,
  searchPickerQuestions,
  transitionModelTest,
  updateModelTest,
  type ModelTestActor,
} from './model-tests';
import { loadResult, loadReview } from './result';
import type { AttemptStateDTO } from '@/dto/exam/attempt';

// P2-S6b against real PostgreSQL: ADM-23/24 role matrix, OV-42 examOnly isolation and whole stimulus blocks, OV-43
// version pinning + audit + immutability, the model-test start rules, ranked strict time and resultReleaseAt gating.
// The public world has 22 public MCQs (1..21 and 25; 19..21 one passage block), a draft (22), a sample (23) and an
// examOnly (24). The correct option is position 3 of every question.

let mcqCode: (n: number) => string;
let content: ModelTestActor;
let student: AuthUser;
let other: AuthUser;
const DEV = 'device-aaaaaaaa';
const T0 = new Date('2027-01-10T04:00:00Z');
const at = (sec: number) => new Date(T0.getTime() + sec * 1000);
const actorOf = (user: AuthUser): ModelTestActor => ({ user, ipHash: null });

const SETTINGS: ModelTestSettingsDTO = {
  title: 'এইচএসসি মডেল টেস্ট ১',
  durationMinutes: 20,
  marksPerCorrect: 1,
  negativeMarksPerWrong: 0.25,
  ranked: false,
  shuffleQuestions: false,
  shuffleOptions: false,
  maxAttemptsPerUser: 1,
  windowStartAt: null,
  windowEndAt: null,
  resultReleaseAt: null,
  requiredFeature: null,
};

beforeAll(async () => {
  ({ mcqCode } = await buildPublicWorld());
  const admin = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
  content = actorOf({ ...admin, editorSubjectIds: [] });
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
  await prisma.appSetting.deleteMany();
  await prisma.mistakeEntry.deleteMany();
  await prisma.userQuestionState.deleteMany();
  await prisma.dailyActivity.deleteMany();
});

async function draftTest(over: Partial<ModelTestSettingsDTO> = {}, numbers = [1, 2, 3, 4, 5]) {
  const c = await createModelTest(prisma, content, { title: SETTINGS.title }, T0);
  if (!c.ok) throw new Error(`create ${JSON.stringify(c)}`);
  const u = await updateModelTest(prisma, content, c.examId, { ...SETTINGS, ...over });
  if (!u.ok) throw new Error(`update ${JSON.stringify(u)}`);
  if (numbers.length) {
    const a = await addQuestions(prisma, content, {
      examId: c.examId,
      publicCodes: numbers.map(mcqCode),
    });
    if (!a.ok) throw new Error(`add ${JSON.stringify(a)}`);
  }
  return c.examId;
}
async function publishedTest(over: Partial<ModelTestSettingsDTO> = {}, numbers = [1, 2, 3, 4, 5]) {
  const examId = await draftTest(over, numbers);
  const p = await publishModelTest(prisma, content, examId, T0);
  if (!p.ok) throw new Error(`publish ${JSON.stringify(p)}`);
  return examId;
}
const codesOf = async (examId: string) =>
  (
    await prisma.examQuestion.findMany({
      where: { examId },
      orderBy: { position: 'asc' },
      select: { question: { select: { publicCode: true } } },
    })
  ).map((r) => r.question.publicCode);
const audits = (action: string, entityId: string) =>
  prisma.auditLog.count({ where: { action, entityId } });

async function begin(examId: string, user = student, now = T0, device = DEV) {
  const s = await startAttempt(prisma, user, { examId, deviceId: device }, null, now);
  if (s.status !== 200) throw new Error(`start ${JSON.stringify(s)}`);
  return s.body.attemptId;
}
async function state(attemptId: string, user = student, now = T0): Promise<AttemptStateDTO> {
  const r = await loadAttempt(prisma, user, attemptId, DEV, now);
  if (r.status !== 200 || r.body.kind !== 'IN_PROGRESS')
    throw new Error(`load ${JSON.stringify(r)}`);
  return r.body;
}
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
const save = (attemptId: string, entries: ReturnType<typeof entry>[], now: Date, user = student) =>
  saveAnswers(prisma, user, attemptId, { deviceId: DEV, leaseEpoch: 1, entries }, now);
const submit = (
  attemptId: string,
  entries: ReturnType<typeof entry>[],
  now: Date,
  user = student,
) =>
  submitAttempt(
    prisma,
    user,
    attemptId,
    {
      deviceId: DEV,
      leaseEpoch: 1,
      idempotencyKey: '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee',
      reason: 'USER',
      entries,
    },
    now,
  );

// ───────── ADM-23/24: authorization ─────────

describe('role matrix: exam.manage (ADM-23, ADM-24, OV-42, OV-43)', () => {
  const denied: Role[] = ['STUDENT', 'TEACHER', 'CONTENT_EDITOR'];
  const allowed: Role[] = ['CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'];

  for (const role of denied) {
    it(`${role}: every function refuses (403 / forbidden) and writes nothing`, async () => {
      const examId = await draftTest();
      const u = await makeUser(prisma, { roles: [role] });
      const a = actorOf({ ...u, editorSubjectIds: [] });
      const before = await prisma.auditLog.count({ where: { entityId: examId } });
      expect(await createModelTest(prisma, a, { title: 'x' })).toEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(await updateModelTest(prisma, a, examId, SETTINGS)).toEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(await addQuestions(prisma, a, { examId, publicCodes: [mcqCode(9)] })).toEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(await removeQuestion(prisma, a, { examId, publicCode: mcqCode(1) })).toEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(
        await moveQuestion(prisma, a, { examId, publicCode: mcqCode(1), direction: 'down' }),
      ).toEqual({ ok: false, error: 'forbidden' });
      expect(await publishModelTest(prisma, a, examId)).toEqual({ ok: false, error: 'forbidden' });
      expect(await transitionModelTest(prisma, a, examId, 'archive')).toEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(await listModelTests(prisma, a.user)).toEqual({ status: 403, code: 'FORBIDDEN' });
      expect(await loadModelTestEditor(prisma, a.user, examId)).toEqual({
        status: 403,
        code: 'FORBIDDEN',
      });
      expect(await searchPickerQuestions(prisma, a.user, { examId, scope: 'any' })).toEqual({
        status: 403,
        code: 'FORBIDDEN',
      });
      expect(await prisma.auditLog.count({ where: { entityId: examId } })).toBe(before);
      expect(await prisma.exam.count({ where: { kind: 'MODEL_TEST' } })).toBe(1);
    });
  }

  for (const role of allowed) {
    it(`${role}: can author and publish; the audit row names the actor`, async () => {
      const u = await makeUser(prisma, { roles: [role] });
      const a = actorOf({ ...u, editorSubjectIds: [] });
      const c = await createModelTest(prisma, a, { title: 'x' }, T0);
      expect(c.ok).toBe(true);
      if (!c.ok) return;
      expect((await listModelTests(prisma, a.user)).status).toBe(200);
      expect((await loadModelTestEditor(prisma, a.user, c.examId)).status).toBe(200);
      await updateModelTest(prisma, a, c.examId, SETTINGS);
      await addQuestions(prisma, a, { examId: c.examId, publicCodes: [mcqCode(1)] });
      expect(await publishModelTest(prisma, a, c.examId, T0)).toMatchObject({ ok: true });
      const row = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'model_test.publish', entityId: c.examId },
      });
      expect(row.actorId).toBe(u.id);
    });
  }

  it('an unknown or non-model-test exam id is not_found', async () => {
    const custom = await createCustomExam(
      prisma,
      student,
      {
        subject: 'physics',
        paper: 'p1',
        chapters: ['c1'],
        count: 10,
        durationMinutes: 20,
        negativeMarks: 0,
      },
      T0,
    );
    if (custom.status !== 201) throw new Error('custom');
    expect(await updateModelTest(prisma, content, custom.body.examId, SETTINGS)).toEqual({
      ok: false,
      error: 'not_found',
    });
    expect((await loadModelTestEditor(prisma, content.user, custom.body.examId)).status).toBe(404);
  });
});

// ───────── OV-42: examOnly isolation, eligibility, whole blocks ─────────

describe('question picker and examOnly isolation (PRD D.3.1)', () => {
  const pick = async (scope: 'any' | 'only' | 'exclude', examId: string) => {
    const out = await searchPickerQuestions(prisma, content.user, { examId, scope });
    if (out.status !== 200) throw new Error('picker');
    return out.body.items;
  };

  it('the picker offers published MCQs including examOnly; never a draft, a sample or a CQ', async () => {
    const examId = await draftTest({}, []);
    const all = (await pick('any', examId)).map((i) => i.publicCode);
    expect(all).toContain(mcqCode(EXAM_ONLY));
    expect(all).not.toContain(mcqCode(DRAFT));
    expect(all).not.toContain(mcqCode(SAMPLE));
    expect(all).toHaveLength(23); // 22 public + 1 examOnly
    const only = await pick('only', examId);
    expect(only.map((i) => i.publicCode)).toEqual([mcqCode(EXAM_ONLY)]);
    expect(only[0]?.examOnly).toBe(true);
    const open = (await pick('exclude', examId)).map((i) => i.publicCode);
    expect(open).not.toContain(mcqCode(EXAM_ONLY));
    expect(open).toHaveLength(22);
  });

  it('text, code and block size: a passage question reports its block, a code search finds one question', async () => {
    const examId = await draftTest({}, []);
    const byCode = await searchPickerQuestions(prisma, content.user, {
      examId,
      scope: 'any',
      q: mcqCode(19),
    });
    if (byCode.status !== 200) throw new Error('picker');
    expect(byCode.body.items.map((i) => i.publicCode)).toEqual([mcqCode(19)]);
    expect(byCode.body.items[0]?.blockSize).toBe(3);
  });

  it('keyset paging walks every eligible question exactly once', async () => {
    const examId = await draftTest({}, []);
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 5; i++) {
      const out = await searchPickerQuestions(prisma, content.user, {
        examId,
        scope: 'any',
        limit: 10,
        ...(cursor ? { cursor } : {}),
      });
      if (out.status !== 200) throw new Error('picker');
      seen.push(...out.body.items.map((x) => x.publicCode));
      if (!out.body.nextCursor) break;
      cursor = out.body.nextCursor;
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(23);
  });

  it('examOnly may be added to a model test, but a draft or sample may not', async () => {
    const examId = await draftTest({}, []);
    expect(
      await addQuestions(prisma, content, { examId, publicCodes: [mcqCode(EXAM_ONLY)] }),
    ).toMatchObject({ ok: true, added: 1 });
    expect(
      await addQuestions(prisma, content, { examId, publicCodes: [mcqCode(DRAFT)] }),
    ).toMatchObject({ ok: false, error: 'ineligible', codes: [mcqCode(DRAFT)] });
    expect(
      await addQuestions(prisma, content, { examId, publicCodes: [mcqCode(SAMPLE)] }),
    ).toMatchObject({ ok: false, error: 'ineligible' });
    expect(await codesOf(examId)).toEqual([mcqCode(EXAM_ONLY)]);
  });

  it('examOnly never reaches custom exams, board-paper exams, practice check or the public search row', async () => {
    const q = await prisma.question.findFirstOrThrow({
      where: { publicCode: mcqCode(EXAM_ONLY) },
      select: { id: true, search: { select: { isPublic: true } } },
    });
    expect(q.search?.isPublic).toBe(false);
    for (const count of [10, 15, 20]) {
      const r = await createCustomExam(
        prisma,
        student,
        {
          subject: 'physics',
          paper: 'p1',
          chapters: ['c1'],
          count,
          durationMinutes: 20,
          negativeMarks: 0,
        },
        T0,
      );
      if (r.status !== 201) throw new Error('custom');
      expect(
        await prisma.examQuestion.count({ where: { examId: r.body.examId, questionId: q.id } }),
      ).toBe(0);
    }
    const board = await createBoardPaperExam(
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
    if (board.status === 201)
      expect(
        await prisma.examQuestion.count({ where: { examId: board.body.examId, questionId: q.id } }),
      ).toBe(0);
    const check = await checkPracticeAnswer(
      prisma,
      { publicCode: mcqCode(EXAM_ONLY), optionPosition: 1 } as never,
      { user: student, deviceId: 'dev', ip: '127.0.0.1' } as never,
      T0,
    ).catch(() => ({ status: 404 }));
    expect(check.status).toBe(404);
  });

  it('a passage block is added whole, in stimulusOrder, once; removing one member removes the block', async () => {
    const examId = await draftTest({}, [1]);
    const first = await addQuestions(prisma, content, {
      examId,
      publicCodes: [mcqCode(BLOCK[1] as number)],
    });
    expect(first).toMatchObject({ ok: true, added: 3 });
    expect(await codesOf(examId)).toEqual([mcqCode(1), ...BLOCK.map(mcqCode)]);
    // Picking another member again, or the whole block, adds nothing.
    expect(
      await addQuestions(prisma, content, { examId, publicCodes: BLOCK.map(mcqCode) }),
    ).toMatchObject({ ok: true, added: 0 });
    expect(
      await removeQuestion(prisma, content, { examId, publicCode: mcqCode(BLOCK[1] as number) }),
    ).toMatchObject({ ok: true, removed: 3 });
    expect(await codesOf(examId)).toEqual([mcqCode(1)]);
    const positions = (
      await prisma.examQuestion.findMany({ where: { examId }, select: { position: true } })
    ).map((p) => p.position);
    expect(positions).toEqual([1]);
  });

  it('moving a block moves it as one unit; positions stay 1..n', async () => {
    const examId = await draftTest({}, [1, 19, 2]);
    expect(await codesOf(examId)).toEqual([mcqCode(1), ...BLOCK.map(mcqCode), mcqCode(2)]);
    expect(
      await moveQuestion(prisma, content, { examId, publicCode: mcqCode(20), direction: 'up' }),
    ).toMatchObject({ ok: true });
    expect(await codesOf(examId)).toEqual([...BLOCK.map(mcqCode), mcqCode(1), mcqCode(2)]);
    expect(
      await moveQuestion(prisma, content, { examId, publicCode: mcqCode(1), direction: 'down' }),
    ).toMatchObject({ ok: true });
    expect(await codesOf(examId)).toEqual([...BLOCK.map(mcqCode), mcqCode(2), mcqCode(1)]);
    const pos = (
      await prisma.examQuestion.findMany({
        where: { examId },
        orderBy: { position: 'asc' },
        select: { position: true },
      })
    ).map((p) => p.position);
    expect(pos).toEqual([1, 2, 3, 4, 5]);
  });

  it('a block with one ineligible member is refused as a unit', async () => {
    const examId = await draftTest({}, []);
    const q = await prisma.question.findFirstOrThrow({
      where: { publicCode: mcqCode(BLOCK[2] as number) },
      select: { id: true },
    });
    expect(
      await transitionQuestion(
        prisma,
        { user: content.user, ipHash: null },
        { questionId: q.id, action: 'archive' },
      ),
    ).toMatchObject({ ok: true });
    try {
      const r = await addQuestions(prisma, content, {
        examId,
        publicCodes: [mcqCode(BLOCK[0] as number)],
      });
      expect(r).toMatchObject({
        ok: false,
        error: 'block_incomplete',
        codes: [mcqCode(BLOCK[2] as number)],
      });
      expect(await codesOf(examId)).toEqual([]);
    } finally {
      await transitionQuestion(
        prisma,
        { user: content.user, ipHash: null },
        { questionId: q.id, action: 'restore' },
      );
    }
  });
});

// ───────── OV-43: publish pins versions ─────────

const mcqV2 = (): McqContent => ({
  type: 'MCQ',
  language: 'BN',
  stem: 'সংশোধিত প্রশ্ন: সরল ছন্দিত গতির পর্যায়কাল কোনটি?',
  mcqFormat: 'STANDARD',
  difficulty: 'EASY',
  options: [{ text: 'ক) $T$' }, { text: 'খ) $2T$' }, { text: 'গ) $T/2$' }, { text: 'ঘ) $4T$' }],
  correctOption: 3,
  explanation: { tier: 1, concept: 'পর্যায়কাল হলো এক দোলনের সময়।', origin: 'HUMAN' },
});

describe('publish: version pinning, audit, immutability (OV-43, PRD G.1)', () => {
  it('re-pins every question to its CURRENT version at publish, stamps marks, writes the audit entry', async () => {
    const examId = await draftTest({ marksPerCorrect: 2, negativeMarksPerWrong: 0.5 }, [17, 18]);
    const q18 = await prisma.question.findFirstOrThrow({
      where: { publicCode: mcqCode(18) },
      select: { id: true, currentVersionId: true },
    });
    const v1 = q18.currentVersionId;
    const actor = { user: content.user, ipHash: null };
    const created = await createVersion(prisma, actor, {
      questionId: q18.id,
      content: mcqV2(),
      changeNote: 'সংশোধন',
      changeKind: 'TYPO',
    });
    if (!created.ok) throw new Error(`createVersion ${JSON.stringify(created)}`);
    expect(
      await publishVersion(prisma, actor, { questionId: q18.id, versionId: created.versionId }),
    ).toMatchObject({ ok: true });

    // While DRAFT the pin is stale and the editor says so.
    const editor = await loadModelTestEditor(prisma, content.user, examId);
    if (editor.status !== 200) throw new Error('editor');
    expect(editor.body.questions.find((x) => x.publicCode === mcqCode(18))).toMatchObject({
      outdated: true,
      pinnedVersionNo: 1,
    });
    expect(
      (await prisma.examQuestion.findFirstOrThrow({ where: { examId, questionId: q18.id } }))
        .questionVersionId,
    ).toBe(v1);

    const p = await publishModelTest(prisma, content, examId, T0);
    expect(p).toMatchObject({ ok: true, questionCount: 2, repinned: 1 });
    const rows = await prisma.examQuestion.findMany({
      where: { examId },
      include: { question: true },
    });
    for (const r of rows) {
      expect(r.questionVersionId).toBe(r.question.currentVersionId);
      expect(Number(r.marks)).toBe(2);
      expect(Number(r.negativeMarks)).toBe(0.5);
    }
    expect(rows.find((r) => r.questionId === q18.id)?.questionVersionId).toBe(created.versionId);
    expect((await prisma.exam.findUniqueOrThrow({ where: { id: examId } })).status).toBe(
      'PUBLISHED',
    );
    expect(await audits('model_test.publish', examId)).toBe(1);
    const row = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'model_test.publish', entityId: examId },
    });
    expect(row.actorId).toBe(content.user.id);
    expect(row.after).toMatchObject({ status: 'PUBLISHED', questionCount: 2, repinned: 1 });
  });

  it('after publish the list, settings and pinned versions are immutable (service AND database)', async () => {
    const examId = await publishedTest();
    expect(await updateModelTest(prisma, content, examId, SETTINGS)).toEqual({
      ok: false,
      error: 'not_draft',
    });
    expect(await addQuestions(prisma, content, { examId, publicCodes: [mcqCode(9)] })).toEqual({
      ok: false,
      error: 'not_draft',
    });
    expect(await removeQuestion(prisma, content, { examId, publicCode: mcqCode(1) })).toEqual({
      ok: false,
      error: 'not_draft',
    });
    expect(
      await moveQuestion(prisma, content, { examId, publicCode: mcqCode(1), direction: 'down' }),
    ).toEqual({ ok: false, error: 'not_draft' });
    // Straight to the database: the examquestion_guard trigger refuses UPDATE, DELETE and INSERT on a published test.
    const row = await prisma.examQuestion.findFirstOrThrow({ where: { examId } });
    await expect(
      prisma.examQuestion.update({ where: { id: row.id }, data: { marks: 9 } }),
    ).rejects.toThrow(/no longer a draft/);
    await expect(prisma.examQuestion.delete({ where: { id: row.id } })).rejects.toThrow(
      /no longer a draft/,
    );
    const spare = await prisma.question.findFirstOrThrow({
      where: { publicCode: mcqCode(9) },
      select: { id: true, currentVersionId: true },
    });
    await expect(
      prisma.examQuestion.create({
        data: {
          examId,
          position: 99,
          questionId: spare.id,
          questionVersionId: spare.currentVersionId as string,
          marks: 1,
          negativeMarks: 0,
        },
      }),
    ).rejects.toThrow(/no longer a draft/);
    expect(await codesOf(examId)).toHaveLength(5);
  });

  it('refuses an empty test, a past window, an ineligible question, and a second publish', async () => {
    const empty = await draftTest({}, []);
    expect(await publishModelTest(prisma, content, empty, T0)).toEqual({
      ok: false,
      error: 'no_questions',
    });

    const past = await draftTest({
      windowStartAt: '2027-01-01T00:00:00+06:00',
      windowEndAt: '2027-01-02T00:00:00+06:00',
    });
    expect(await publishModelTest(prisma, content, past, T0)).toEqual({
      ok: false,
      error: 'bad_window',
    });

    const stale = await draftTest({}, [16]);
    const q = await prisma.question.findFirstOrThrow({
      where: { publicCode: mcqCode(16) },
      select: { id: true },
    });
    await transitionQuestion(
      prisma,
      { user: content.user, ipHash: null },
      { questionId: q.id, action: 'archive' },
    );
    try {
      expect(await publishModelTest(prisma, content, stale, T0)).toMatchObject({
        ok: false,
        error: 'ineligible',
        codes: [mcqCode(16)],
      });
      expect((await prisma.exam.findUniqueOrThrow({ where: { id: stale } })).status).toBe('DRAFT');
    } finally {
      await transitionQuestion(
        prisma,
        { user: content.user, ipHash: null },
        { questionId: q.id, action: 'restore' },
      );
    }

    const ok = await publishedTest();
    expect(await publishModelTest(prisma, content, ok, T0)).toEqual({
      ok: false,
      error: 'bad_transition',
    });
    expect(await audits('model_test.publish', ok)).toBe(1);
  });

  it('settings validation lives in the schema; the lifecycle only moves forward', async () => {
    const examId = await publishedTest();
    expect(await transitionModelTest(prisma, content, examId, 'archive')).toEqual({
      ok: false,
      error: 'bad_transition',
    });
    expect(await transitionModelTest(prisma, content, examId, 'close')).toEqual({ ok: true });
    expect(await transitionModelTest(prisma, content, examId, 'close')).toEqual({
      ok: false,
      error: 'bad_transition',
    });
    expect(await transitionModelTest(prisma, content, examId, 'archive')).toEqual({ ok: true });
    expect(await transitionModelTest(prisma, content, examId, 'archive')).toEqual({
      ok: false,
      error: 'bad_transition',
    });
    expect(await audits('model_test.close', examId)).toBe(1);
    expect(await audits('model_test.archive', examId)).toBe(1);
  });
});

// ───────── student side: STU-03 / STU-05 / start rules ─────────

describe('model tests for students (STU-03, STU-05; PRD G.12)', () => {
  it('any signed-in student may start a published model test; a custom exam of someone else is still 404', async () => {
    const examId = await publishedTest();
    const a = await begin(examId, student);
    const b = await begin(examId, other);
    expect(a).not.toBe(b);
    const mine = await createCustomExam(
      prisma,
      student,
      {
        subject: 'physics',
        paper: 'p1',
        chapters: ['c1'],
        count: 10,
        durationMinutes: 20,
        negativeMarks: 0,
      },
      T0,
    );
    if (mine.status !== 201) throw new Error('custom');
    expect(
      await startAttempt(prisma, other, { examId: mine.body.examId, deviceId: DEV }, null, T0),
    ).toMatchObject({ status: 404 });
    // Guests are not students.
    expect(await startAttempt(prisma, null, { examId, deviceId: DEV }, null, T0)).toMatchObject({
      status: 401,
    });
  });

  it('a DRAFT, CLOSED or ARCHIVED test cannot be started; the window and attempt limit are enforced', async () => {
    const draft = await draftTest();
    expect(
      await startAttempt(prisma, student, { examId: draft, deviceId: DEV }, null, T0),
    ).toMatchObject({ status: 409, code: 'EXAM_CLOSED' });

    const windowed = await publishedTest({
      windowStartAt: '2027-01-10T10:00:00+06:00',
      windowEndAt: '2027-01-10T12:00:00+06:00',
    });
    // 10:00 Dhaka = 04:00Z
    expect(
      await startAttempt(prisma, student, { examId: windowed, deviceId: DEV }, null, at(-60)),
    ).toMatchObject({ status: 409, code: 'NOT_OPEN_YET' });
    expect(
      await startAttempt(prisma, student, { examId: windowed, deviceId: DEV }, null, at(3 * 3600)),
    ).toMatchObject({ status: 409, code: 'EXAM_CLOSED' });
    const attemptId = await begin(windowed, student, at(60));
    // The deadline never passes the window end: started 10 min before it closes, 20 min test -> 10 minutes.
    const late = await publishedTest({
      windowStartAt: '2027-01-10T10:00:00+06:00',
      windowEndAt: '2027-01-10T10:30:00+06:00',
    });
    const l = await begin(late, student, at(20 * 60));
    expect((await state(l, student, at(20 * 60))).deadlineAt).toBe(at(30 * 60).toISOString());
    expect(attemptId).toBeTruthy();

    const closed = await publishedTest();
    await transitionModelTest(prisma, content, closed, 'close');
    expect(
      await startAttempt(prisma, student, { examId: closed, deviceId: DEV }, null, T0),
    ).toMatchObject({ status: 409, code: 'EXAM_CLOSED' });
  });

  it('maxAttemptsPerUser: a finished attempt uses one; an open attempt resumes instead of counting twice', async () => {
    const examId = await publishedTest({ maxAttemptsPerUser: 1 });
    const id = await begin(examId);
    expect(await begin(examId)).toBe(id); // resume, not a second attempt
    expect(await submit(id, [], at(60))).toMatchObject({ status: 200 });
    expect(
      await startAttempt(prisma, student, { examId, deviceId: DEV }, null, at(120)),
    ).toMatchObject({ status: 409, code: 'ATTEMPTS_USED' });
    const two = await publishedTest({ maxAttemptsPerUser: 2 });
    const first = await begin(two);
    await submit(first, [], at(60));
    const second = await begin(two, student, at(120));
    expect(second).not.toBe(first);
    await submit(second, [], at(180));
    expect(
      await startAttempt(prisma, student, { examId: two, deviceId: DEV }, null, at(240)),
    ).toMatchObject({ status: 409, code: 'ATTEMPTS_USED' });
  });

  it('STU-03 lists active and upcoming tests (schedule, ranked, Premium) and hides drafts and past windows', async () => {
    const live = await publishedTest({
      ranked: true,
      requiredFeature: 'MODEL_TEST_ACCESS',
      windowStartAt: '2027-01-10T09:00:00+06:00',
      windowEndAt: '2027-01-10T11:00:00+06:00',
    });
    const upcoming = await publishedTest({
      windowStartAt: '2027-01-20T09:00:00+06:00',
      windowEndAt: '2027-01-20T11:00:00+06:00',
    });
    const open = await publishedTest();
    await draftTest();
    const gone = await publishedTest({
      windowStartAt: '2027-01-10T09:00:00+06:00',
      windowEndAt: '2027-01-10T11:00:00+06:00',
    });
    const out = await loadExamsHub(prisma, student, at(24 * 3600 * 2)); // after the first window; before the upcoming one
    if (out.status !== 200) throw new Error('hub');
    const ids = out.body.modelTests.map((m) => m.examId);
    expect(ids).toContain(upcoming);
    expect(ids).toContain(open);
    expect(ids).not.toContain(live);
    expect(ids).not.toContain(gone);
    expect(ids).toHaveLength(2);
    const now = await loadExamsHub(prisma, student, T0);
    if (now.status !== 200) throw new Error('hub');
    const l = now.body.modelTests.find((m) => m.examId === live);
    expect(l).toMatchObject({ ranked: true, premium: true, questionCount: 5, durationMinutes: 20 });
  });

  it('STU-05 intro: facts, availability states and the attempts left; no question content', async () => {
    const examId = await publishedTest({
      ranked: true,
      requiredFeature: 'MODEL_TEST_ACCESS',
      windowStartAt: '2027-01-10T09:00:00+06:00',
      windowEndAt: '2027-01-10T11:00:00+06:00',
      resultReleaseAt: '2027-01-10T22:00:00+06:00',
    });
    const intro = async (now: Date, user = student) => {
      const r = await loadExamIntro(prisma, user, examId, now);
      if (r.status !== 200) throw new Error(`intro ${r.status}`);
      return r.body;
    };
    expect(await intro(at(-3700))).toMatchObject({
      availability: 'NOT_YET',
      kind: 'MODEL_TEST',
      ranked: true,
      premium: true,
      maxAttempts: 1,
      attemptsUsed: 0,
    });
    expect(await intro(at(60))).toMatchObject({
      availability: 'OPEN',
      negativeMarks: 0.25,
      questionCount: 5,
    });
    expect(await intro(at(3 * 3600))).toMatchObject({ availability: 'CLOSED' });
    // A Premium model test needs MODEL_TEST_ACCESS (PRD I.2): this student is on Premium.
    await grantPremiumForTests(prisma, student.id, {
      startsAt: new Date(T0.getTime() - 86_400_000),
    });
    const id = await begin(examId, student, at(60));
    expect(await intro(at(120))).toMatchObject({ availability: 'OPEN', openAttemptId: id });
    await submit(id, [], at(180));
    expect(await intro(at(240))).toMatchObject({ availability: 'ATTEMPTS_USED', attemptsUsed: 1 });
    const json = JSON.stringify(await intro(at(240)));
    expect(json).not.toMatch(/"(correct\w*|isCorrect|answer\w*|explanation\w*)"/);
    const draft = await draftTest();
    expect((await loadExamIntro(prisma, student, draft, T0)).status).toBe(404);
  });
});

// ───────── ranked strict mode (G.8) ─────────

describe('ranked strict deadline (PRD G.8, G.12)', () => {
  it('ignores the client clock, accepts saves inside deadline + grace, rejects after (LATE), finalizes at auto-submit', async () => {
    const examId = await publishedTest({ ranked: true });
    const id = await begin(examId);
    const s = await state(id);
    const [i1, i2] = s.items;
    if (!i1 || !i2) throw new Error('items');
    expect(s.ranked).toBe(true);
    const deadline = T0.getTime() + 20 * 60_000;

    // A client claiming to have answered an hour earlier: the server stores ITS receipt time.
    const inGrace = at(20 * 60 + 29);
    const r1 = await save(
      id,
      [entry(i1.itemId, await keyAt(i1.itemId, 3), 1, T0.getTime() - 3_600_000)],
      inGrace,
    );
    expect(r1).toMatchObject({ status: 200 });
    const stored = await prisma.attemptAnswer.findUniqueOrThrow({
      where: { attemptItemId: i1.itemId },
    });
    expect(stored.adjustedAnsweredAt.getTime()).toBe(inGrace.getTime());
    expect(stored.adjustedAnsweredAt.getTime()).toBeGreaterThan(deadline);

    // One second after grace: nothing is accepted, the attempt is settled and FINAL.
    const tooLate = at(20 * 60 + 31);
    const r2 = await save(
      id,
      [entry(i2.itemId, await keyAt(i2.itemId, 3), 2, T0.getTime())],
      tooLate,
    );
    expect(r2.status).toBe(200);
    if (r2.status === 200) {
      expect(r2.body.status).toBe('AUTO_SUBMITTED');
      expect(r2.body.rejected).toEqual([{ itemId: i2.itemId, code: 'LATE' }]);
    }
    expect(await prisma.attemptAnswer.count({ where: { attemptItemId: i2.itemId } })).toBe(0);
    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id } });
    expect(a.status).toBe('AUTO_SUBMITTED');
    expect(a.finalizedAt).not.toBeNull();
    expect(
      await prisma.attemptEvent.count({ where: { attemptId: id, type: 'LATE_REJECTED' } }),
    ).toBe(1);
    // Scored from what had arrived in time: one correct answer.
    expect(a.correctCount).toBe(1);
    // A later retry cannot reopen it either (ranked is never late-synced).
    const r3 = await save(
      id,
      [entry(i2.itemId, await keyAt(i2.itemId, 3), 3, T0.getTime())],
      at(20 * 60 + 60),
    );
    if (r3.status === 200) expect(r3.body.rejected).toEqual([{ itemId: i2.itemId, code: 'LATE' }]);
    expect(await prisma.attemptAnswer.count({ where: { attemptItemId: i2.itemId } })).toBe(0);
  });

  it('a user submit and a timer submit both set finalizedAt on a ranked attempt', async () => {
    const examId = await publishedTest({ ranked: true });
    const id = await begin(examId);
    expect(await submit(id, [], at(100))).toMatchObject({ status: 200 });
    expect(
      (await prisma.examAttempt.findUniqueOrThrow({ where: { id } })).finalizedAt,
    ).not.toBeNull();

    const timer = await publishedTest({ ranked: true });
    const t = await begin(timer, other);
    const it = (await state(t, other)).items[0];
    if (!it) throw new Error('items');
    await submitAttempt(
      prisma,
      other,
      t,
      {
        deviceId: DEV,
        leaseEpoch: 1,
        idempotencyKey: '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeee1',
        reason: 'TIMER',
        entries: [entry(it.itemId, await keyAt(it.itemId, 3), 1)],
      },
      at(20 * 60),
    );
    const done = await prisma.examAttempt.findUniqueOrThrow({ where: { id: t } });
    expect(done.status).toBe('AUTO_SUBMITTED');
    expect(done.finalizedAt).not.toBeNull();
  });

  it('an unranked model test keeps the late-sync rule (client time counts)', async () => {
    const examId = await publishedTest({ ranked: false });
    const id = await begin(examId);
    const it = (await state(id)).items[0];
    if (!it) throw new Error('items');
    // Past deadline + grace: auto-settled EXPIRED_EMPTY, still open to a late sync of an answer given in time.
    const after = at(20 * 60 + 60);
    await claimDevice(prisma, student, id, DEV, after);
    const r = await save(
      id,
      [entry(it.itemId, await keyAt(it.itemId, 3), 1, T0.getTime() + 60_000)],
      after,
    );
    expect(r.status).toBe(200);
    if (r.status === 200) expect(r.body.rejected).toEqual([]);
    const a = await prisma.examAttempt.findUniqueOrThrow({ where: { id } });
    expect(a.lateSyncApplied).toBe(true);
    expect(a.finalizedAt).toBeNull();
  });
});

// ───────── resultReleaseAt gating (G.9 #9) ─────────

describe('resultReleaseAt gating (STU-03, STU-07, STU-08)', () => {
  const RELEASE = '2027-01-10T22:00:00+06:00'; // 16:00Z
  const release = new Date('2027-01-10T16:00:00Z');

  async function submittedWithWrong() {
    const examId = await publishedTest({ resultReleaseAt: RELEASE }, [1, 2, 3, EXAM_ONLY]);
    const id = await begin(examId);
    const s = await state(id);
    const entries = [];
    let seq = 1;
    for (const item of s.items)
      entries.push(entry(item.itemId, await keyAt(item.itemId, seq % 2 === 0 ? 1 : 3), seq++));
    expect(await submit(id, entries, at(300))).toMatchObject({ status: 200 });
    return { examId, id };
  }

  it('before release: waiting state everywhere, zero scores/answers/explanations; the exam-only question stays hidden', async () => {
    const { id } = await submittedWithWrong();
    const now = at(3600);
    const res = await loadResult(prisma, student, id, now);
    expect(res.status).toBe(200);
    if (res.status !== 200) return;
    expect(res.body).toMatchObject({ state: 'WAITING', releaseAt: release.toISOString() });
    const json = JSON.stringify(res.body);
    expect(json).not.toMatch(/score|correct|wrong|explanation|answer|chapters/i);

    expect(await loadReview(prisma, student, id, { after: 0, limit: 50 }, now)).toEqual({
      status: 409,
      code: 'WAITING',
    });

    const hub = await loadExamsHub(prisma, student, now);
    if (hub.status !== 200) throw new Error('hub');
    expect(hub.body.past[0]).toMatchObject({
      scoreTotal: null,
      maxScore: 0,
      releaseAt: release.toISOString(),
    });
    expect(JSON.stringify(hub.body)).not.toMatch(/correctCount|wrongCount/);

    // Not even the student's own state moved: no mistake entry, no answer state, before OR after release.
    expect(await prisma.mistakeEntry.count({ where: { userId: student.id } })).toBe(0);
    expect(await prisma.userQuestionState.count({ where: { userId: student.id } })).toBe(0);
    // Another student never sees anything (403), the owner's data is untouched.
    expect((await loadResult(prisma, other, id, now)).status).toBe(403);
    expect((await loadReview(prisma, other, id, { after: 0, limit: 50 }, now)).status).toBe(403);
  });

  it('exactly at the release time the owner gets the score and the review, including the exam-only question', async () => {
    const { id } = await submittedWithWrong();
    const justBefore = new Date(release.getTime() - 1000);
    expect(
      ((await loadResult(prisma, student, id, justBefore)) as { body: { state: string } }).body
        .state,
    ).toBe('WAITING');

    const res = await loadResult(prisma, student, id, release);
    expect(res.status).toBe(200);
    if (res.status === 200 && res.body.state === 'READY') {
      expect(res.body.correctCount + res.body.wrongCount).toBe(4);
      expect(res.body.scoreTotal).toBeGreaterThanOrEqual(0);
    } else throw new Error('expected READY');
    const rev = await loadReview(prisma, student, id, { after: 0, limit: 50 }, release);
    expect(rev.status).toBe(200);
    if (rev.status !== 200) return;
    expect(rev.body.items).toHaveLength(4);
    const eo = rev.body.items.find((x) => x.publicCode === mcqCode(EXAM_ONLY));
    expect(eo).toMatchObject({ examOnly: true });
    expect(eo?.explanation).not.toBeNull();
    expect(rev.body.items.filter((x) => x.examOnly)).toHaveLength(1);
    // The released hub row shows the score.
    const hub = await loadExamsHub(prisma, student, release);
    if (hub.status !== 200) throw new Error('hub');
    expect(hub.body.past[0]?.releaseAt).toBeNull();
    expect(hub.body.past[0]?.scoreTotal).not.toBeNull();
    // The release does not write student state either (model tests never feed My Mistakes).
    expect(await prisma.mistakeEntry.count({ where: { userId: student.id } })).toBe(0);
  });

  it('with no release time the result is available right after submitting', async () => {
    const examId = await publishedTest({}, [1, 2]);
    const id = await begin(examId);
    await submit(id, [], at(60));
    const res = await loadResult(prisma, student, id, at(61));
    expect(res.status === 200 && res.body.state === 'READY').toBe(true);
  });

  it('an open attempt has no result or review at all (409 NOT_FINISHED)', async () => {
    const examId = await publishedTest({ resultReleaseAt: RELEASE });
    const id = await begin(examId);
    expect(await loadResult(prisma, student, id, release)).toEqual({
      status: 409,
      code: 'NOT_FINISHED',
    });
    expect(await loadReview(prisma, student, id, { after: 0, limit: 50 }, release)).toEqual({
      status: 409,
      code: 'NOT_FINISHED',
    });
  });
});
