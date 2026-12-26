import { Prisma, uuidv7, type PrismaClient } from '@hsc/db';
import {
  attemptFinishedSchema,
  attemptStateSchema,
  examItemSelect,
  saveResultSchema,
  startResultSchema,
  submitResultSchema,
  toExamItemDTO,
  toSavedAnswers,
  type AttemptFinishedDTO,
  type AttemptStateDTO,
  type SaveAnswersInput,
  type SaveEntry,
  type SaveResultDTO,
  type StartResultDTO,
  type SubmitInput,
  type SubmitResultDTO,
} from '@/dto/exam/attempt';
import { authorize, type AuthUser } from '../auth/authorize';
import {
  checkFeatureLimit,
  lockUser,
  planLimitOutcome,
  type PlanLimitOutcome,
} from '../plans/limits';
import { premiumExamCapReached } from '../antibot/exam-cap';
import { loadPracticeSettings } from '../practice/settings';
import { computeDeadline, orderOptions, orderQuestions, resolveOptionKey } from './order';
import { scoreAttempt } from './score';
import { loadExamSettings, type ExamSettings } from './settings';

// Attempt lifecycle (PRD D.6, D.10, G.1–G.8, G.11). Every write that changes an attempt takes
// `SELECT … FOR UPDATE` on its ExamAttempt row first, so saves, submits, claims and the sweeper serialise per attempt.
// The device lease is checked before anything is written (G.6): a stale device gets 409 DEVICE_SUPERSEDED and the only
// write is its audit event. Nothing here computes correctness except `scoreAttempt`, which runs at submission.

type Tx = Prisma.TransactionClient;

export type Fail<C extends string, S extends number> = { status: S; code: C };
type Common = Fail<'LOGIN_REQUIRED', 401> | Fail<'FORBIDDEN', 403> | Fail<'NOT_FOUND', 404>;

export type StartOutcome =
  | { status: 200; body: StartResultDTO }
  | Common
  | Fail<'EXAM_CLOSED' | 'NOT_OPEN_YET' | 'ATTEMPTS_USED', 409>
  | Fail<'RATE_LIMITED', 429>
  | PlanLimitOutcome;

export type LoadOutcome = { status: 200; body: AttemptStateDTO | AttemptFinishedDTO } | Common;

export type ClaimOutcome = LoadOutcome | Fail<'NOT_IN_PROGRESS', 409>;

export type SaveOutcome =
  { status: 200; body: SaveResultDTO } | Common | Fail<'DEVICE_SUPERSEDED', 409>;

export type SubmitOutcome =
  { status: 200; body: SubmitResultDTO } | Common | Fail<'DEVICE_SUPERSEDED', 409>;

const TX_OPTS = { timeout: 20_000, maxWait: 10_000 } as const;

const attemptCore = {
  id: true,
  userId: true,
  status: true,
  startedAt: true,
  deadlineAt: true,
  submittedAt: true,
  activeDeviceId: true,
  leaseEpoch: true,
  lateSyncApplied: true,
  finalizedAt: true,
  exam: {
    select: {
      title: true,
      kind: true,
      ranked: true,
      durationSeconds: true,
      negativeMarksPerWrong: true,
    },
  },
} as const satisfies Prisma.ExamAttemptSelect;
type AttemptCore = Prisma.ExamAttemptGetPayload<{ select: typeof attemptCore }>;

async function lockAttempt(tx: Tx, attemptId: string): Promise<AttemptCore | null> {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM "ExamAttempt" WHERE id = ${attemptId}::uuid FOR UPDATE`;
  if (locked.length === 0) return null;
  return tx.examAttempt.findUnique({ where: { id: attemptId }, select: attemptCore });
}

const event = (
  tx: Tx,
  attemptId: string,
  type: string,
  payload?: Prisma.InputJsonValue,
  at?: Date,
) =>
  tx.attemptEvent.create({
    data: {
      attemptId,
      type,
      ...(payload !== undefined ? { payload } : {}),
      ...(at ? { createdAt: at } : {}),
    },
    select: { id: true },
  });

const iso = (d: Date) => d.toISOString();
const graceMs = (s: ExamSettings) => s.graceSeconds * 1000;

// ───────── start (POST /api/attempts) ─────────

export async function startAttempt(
  prisma: PrismaClient,
  user: AuthUser | null,
  input: { examId: string; deviceId: string },
  clientInfo: string | null,
  now: Date = new Date(),
): Promise<StartOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (!authorize(user, 'practice.use').ok) return { status: 403, code: 'FORBIDDEN' };

  const exam = await prisma.exam.findUnique({
    where: { id: input.examId },
    select: {
      id: true,
      kind: true,
      requiredFeature: true,
      createdById: true,
      status: true,
      durationSeconds: true,
      windowStartAt: true,
      windowEndAt: true,
      maxAttemptsPerUser: true,
      shuffleQuestions: true,
      shuffleOptions: true,
      questions: {
        select: {
          questionId: true,
          position: true,
          questionVersionId: true,
          marks: true,
          negativeMarks: true,
          question: { select: { stimulusGroupId: true, stimulusOrder: true } },
        },
        orderBy: { position: 'asc' },
      },
    },
  });
  // Custom and board-paper exams are private to their creator (D.6). A platform Model Test (P2-S6b) is open to every
  // signed-in student while PUBLISHED and inside its window. Teacher exams arrive with Phase 3 and answer 404 here.
  // `requiredFeature` (Premium model test) and the Free exams-per-day limit are enforced below, inside the start
  // transaction, from the database (PRD I.2, I.6).
  const mine =
    (exam?.kind === 'CUSTOM' || exam?.kind === 'BOARD_PAPER') && exam.createdById === user.id;
  if (!exam || !(mine || exam.kind === 'MODEL_TEST')) return { status: 404, code: 'NOT_FOUND' };
  if (exam.status !== 'PUBLISHED') return { status: 409, code: 'EXAM_CLOSED' };
  if (exam.windowStartAt && exam.windowStartAt > now) return { status: 409, code: 'NOT_OPEN_YET' };
  if (exam.windowEndAt && exam.windowEndAt <= now) return { status: 409, code: 'EXAM_CLOSED' };

  const open = await prisma.examAttempt.findFirst({
    where: { examId: exam.id, userId: user.id, status: 'IN_PROGRESS' },
    select: { id: true },
  });
  if (open) return resumed(open.id, now);

  const used = await prisma.examAttempt.aggregate({
    where: { examId: exam.id, userId: user.id },
    _count: { _all: true },
    _max: { attemptNo: true },
  });
  if (exam.maxAttemptsPerUser !== null && used._count._all >= exam.maxAttemptsPerUser)
    return { status: 409, code: 'ATTEMPTS_USED' };

  const versionIds = exam.questions.map((q) => q.questionVersionId);
  const options = await prisma.mcqOption.findMany({
    where: { questionVersionId: { in: versionIds } },
    select: { id: true, questionVersionId: true, position: true },
    orderBy: [{ questionVersionId: 'asc' }, { position: 'asc' }],
  });
  const optionsOf = new Map<string, string[]>();
  for (const o of options) {
    const list = optionsOf.get(o.questionVersionId) ?? [];
    list.push(o.id);
    optionsOf.set(o.questionVersionId, list);
  }

  const attemptId = uuidv7();
  const order = orderQuestions(
    exam.questions.map((q) => ({
      questionId: q.questionId,
      position: q.position,
      stimulusGroupId: q.question.stimulusGroupId,
      stimulusOrder: q.question.stimulusOrder,
    })),
    exam.shuffleQuestions,
    attemptId,
  );
  const byQuestion = new Map(exam.questions.map((q) => [q.questionId, q]));
  const items = order.flatMap((questionId, i) => {
    const q = byQuestion.get(questionId);
    const opts = q ? optionsOf.get(q.questionVersionId) : undefined;
    if (!q || !opts || opts.length < 2) return [];
    return [
      {
        attemptId,
        position: i + 1,
        questionId,
        questionVersionId: q.questionVersionId,
        optionOrder: orderOptions(opts, exam.shuffleOptions, attemptId, questionId),
        marks: q.marks,
        negativeMarks: q.negativeMarks,
      },
    ];
  });
  if (items.length === 0) return { status: 404, code: 'NOT_FOUND' };
  // Positions are contiguous even if an item was dropped (unique (attemptId, position)).
  items.forEach((it, i) => (it.position = i + 1));

  try {
    const refused = await prisma.$transaction(async (tx): Promise<StartOutcome | null> => {
      // D.10 + I.6: serialise this student's limit check and the insert, and read the plan from the database.
      await lockUser(tx, user.id);
      if (exam.requiredFeature) {
        const c = await checkFeatureLimit(tx, user.id, exam.requiredFeature, now);
        if (!c.allowed) return planLimitOutcome(c);
      }
      if (exam.kind === 'CUSTOM' || exam.kind === 'BOARD_PAPER') {
        const c = await checkFeatureLimit(tx, user.id, 'EXAMS_PER_DAY', now);
        if (!c.allowed) return planLimitOutcome(c);
      }
      // P2-S10a: silent fair-use cap on a paid account's daily starts (ADM-25). A neutral 429, not an OV-12 sheet.
      if (await premiumExamCapReached(tx, user, now)) return { status: 429, code: 'RATE_LIMITED' };
      await tx.examAttempt.create({
        data: {
          id: attemptId,
          examId: exam.id,
          userId: user.id,
          attemptNo: (used._max.attemptNo ?? 0) + 1,
          status: 'IN_PROGRESS',
          startedAt: now,
          deadlineAt: computeDeadline(now, exam.durationSeconds, exam.windowEndAt),
          activeDeviceId: input.deviceId,
          leaseEpoch: 1,
          activeDeviceSince: now,
          clientInfo,
        },
        select: { id: true },
      });
      await tx.attemptItem.createMany({ data: items });
      await event(tx, attemptId, 'START', { items: items.length }, now);
      return null;
    }, TX_OPTS);
    if (refused) return refused;
  } catch (e) {
    // attempt_one_open: a concurrent start (double tap, two tabs) created the open attempt first -> resume that one.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const raced = await prisma.examAttempt.findFirst({
        where: { examId: exam.id, userId: user.id, status: 'IN_PROGRESS' },
        select: { id: true },
      });
      if (raced) return resumed(raced.id, now);
    }
    throw e;
  }
  return {
    status: 200,
    body: startResultSchema.parse({ attemptId, resumed: false, serverNow: iso(now) }),
  };
}

const resumed = (attemptId: string, now: Date): StartOutcome => ({
  status: 200,
  body: startResultSchema.parse({ attemptId, resumed: true, serverNow: iso(now) }),
});

// ───────── load (GET /api/attempts/{id}) ─────────

export async function loadAttempt(
  prisma: PrismaClient,
  user: AuthUser | null,
  attemptId: string,
  deviceId: string,
  now: Date = new Date(),
): Promise<LoadOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const head = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    select: { userId: true, status: true, deadlineAt: true },
  });
  if (!head) return { status: 404, code: 'NOT_FOUND' };
  if (!authorize(user, 'exam.attempt', { ownerId: head.userId }).ok)
    return { status: 403, code: 'FORBIDDEN' };

  const settings = await loadExamSettings(prisma);
  // The deadline passed and the sweeper has not run yet: settle it now so the student never sees a stale open attempt.
  if (
    head.status === 'IN_PROGRESS' &&
    now.getTime() > head.deadlineAt.getTime() + graceMs(settings)
  )
    await settleExpired(prisma, attemptId, now);

  const a = await prisma.examAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: attemptCore,
  });
  if (a.status !== 'IN_PROGRESS') return { status: 200, body: finished(a.id, a.status) };

  const [items, answers] = await Promise.all([
    prisma.attemptItem.findMany({
      where: { attemptId },
      select: examItemSelect,
      orderBy: { position: 'asc' },
    }),
    prisma.attemptAnswer.findMany({
      where: { item: { attemptId } },
      select: { attemptItemId: true, selectedOptionId: true, clientSeq: true, leaseEpoch: true },
    }),
  ]);
  const orderByItem = new Map(items.map((i) => [i.id, i.optionOrder]));
  const ack = answers.reduce(
    (m, r) => (r.leaseEpoch === a.leaseEpoch ? Math.max(m, r.clientSeq) : m),
    0,
  );
  return {
    status: 200,
    body: attemptStateSchema.parse({
      kind: 'IN_PROGRESS',
      attemptId: a.id,
      examTitle: a.exam.title,
      examKind: a.exam.kind,
      ranked: a.exam.ranked,
      startedAt: iso(a.startedAt),
      deadlineAt: iso(a.deadlineAt),
      serverNow: iso(now),
      durationSeconds: a.exam.durationSeconds,
      graceSeconds: settings.graceSeconds,
      negativeMarking: Number(a.exam.negativeMarksPerWrong) > 0,
      deviceStatus: a.activeDeviceId === deviceId ? 'ACTIVE' : 'OTHER_DEVICE_ACTIVE',
      leaseEpoch: a.leaseEpoch,
      ackSeq: ack,
      items: items.map(toExamItemDTO),
      saved: toSavedAnswers(answers, orderByItem),
    }),
  };
}

const finished = (attemptId: string, status: AttemptCore['status']): AttemptFinishedDTO =>
  attemptFinishedSchema.parse({ kind: 'FINISHED', attemptId, status });

// ───────── claim (POST /api/attempts/{id}/claim-device, G.7.1) ─────────

export async function claimDevice(
  prisma: PrismaClient,
  user: AuthUser | null,
  attemptId: string,
  deviceId: string,
  now: Date = new Date(),
): Promise<ClaimOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const head = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    select: { userId: true, status: true, deadlineAt: true },
  });
  if (!head) return { status: 404, code: 'NOT_FOUND' };
  if (!authorize(user, 'exam.attempt', { ownerId: head.userId }).ok)
    return { status: 403, code: 'FORBIDDEN' };

  const settings = await loadExamSettings(prisma);
  if (
    head.status === 'IN_PROGRESS' &&
    now.getTime() > head.deadlineAt.getTime() + graceMs(settings)
  )
    await settleExpired(prisma, attemptId, now);
  // One atomic statement: the new device takes the lease and the epoch moves forward, or nothing changes.
  const claimed = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ leaseEpoch: number }[]>`
      UPDATE "ExamAttempt"
      SET "activeDeviceId" = ${deviceId}, "leaseEpoch" = "leaseEpoch" + 1, "activeDeviceSince" = ${now}
      WHERE id = ${attemptId}::uuid AND "userId" = ${user.id}::uuid AND status = 'IN_PROGRESS'
        AND ${now} < "deadlineAt" + make_interval(secs => ${settings.graceSeconds})
      RETURNING "leaseEpoch"`;
    if (rows.length === 0) return null;
    await event(tx, attemptId, 'DEVICE_CLAIMED', { epoch: rows[0]?.leaseEpoch ?? 0 }, now);
    return rows[0];
  });
  if (!claimed) {
    const cur = await prisma.examAttempt.findUnique({
      where: { id: attemptId },
      select: { status: true },
    });
    if (cur && cur.status !== 'IN_PROGRESS')
      return { status: 200, body: finished(attemptId, cur.status) };
    return { status: 409, code: 'NOT_IN_PROGRESS' };
  }
  return loadAttempt(prisma, user, attemptId, deviceId, now);
}

// ───────── shared write steps (caller holds the row lock) ─────────

interface Applied {
  applied: number;
  appliedNonNull: number;
  ackSeq: number;
  rejected: SaveResultDTO['rejected'];
}

/**
 * Upsert answers with the seq guard (G.6): a newer lease epoch wins, within one epoch a higher seq wins, and a stale or
 * repeated entry changes nothing yet is acknowledged. `onlyBefore` is the unranked late-sync rule (G.8): only entries
 * whose `adjustedAnsweredAt` is not after the deadline apply. isCorrect/awardedMarks are never touched here: they hold
 * the previous scoring that the next scoring diffs against.
 */
async function applyEntries(
  tx: Tx,
  a: AttemptCore,
  entries: readonly SaveEntry[],
  device: { deviceId: string; leaseEpoch: number },
  now: Date,
  onlyBefore: Date | null,
): Promise<Applied> {
  const items = await tx.attemptItem.findMany({
    where: { attemptId: a.id },
    select: { id: true, optionOrder: true },
  });
  const order = new Map(items.map((i) => [i.id, i.optionOrder]));
  const out: Applied = { applied: 0, appliedNonNull: 0, ackSeq: 0, rejected: [] };

  // One row per item: the entry with the highest seq of the batch.
  const latest = new Map<string, SaveEntry>();
  for (const e of entries) {
    out.ackSeq = Math.max(out.ackSeq, e.seq);
    const prev = latest.get(e.itemId);
    if (!prev || e.seq > prev.seq) latest.set(e.itemId, e);
  }
  const ceiling = now.getTime() + 5 * 60_000; // a wild phone clock never stores a far-future time
  for (const e of latest.values()) {
    const optionOrder = order.get(e.itemId);
    if (!optionOrder) {
      out.rejected.push({ itemId: e.itemId, code: 'BAD_ITEM' });
      continue;
    }
    const optionId = e.optionKey === null ? null : resolveOptionKey(optionOrder, e.optionKey);
    if (e.optionKey !== null && optionId === null) {
      out.rejected.push({ itemId: e.itemId, code: 'BAD_KEY' });
      continue;
    }
    // Ranked attempts are strict and server-authoritative (G.8): the client's clock is ignored, the server receipt time
    // is the answer time. Unranked attempts keep the offset-corrected client time for late sync.
    const answeredAt = a.exam.ranked ? now : new Date(Math.min(e.adjustedAnsweredAt, ceiling));
    if (onlyBefore && answeredAt > onlyBefore) {
      out.rejected.push({ itemId: e.itemId, code: 'LATE' });
      continue;
    }
    const rows = await tx.$queryRaw<{ n: number }[]>`
      INSERT INTO "AttemptAnswer" ("attemptItemId", "selectedOptionId", "deviceId", "leaseEpoch", "clientSeq",
        "adjustedAnsweredAt", "serverReceivedAt")
      VALUES (${e.itemId}::uuid, ${optionId}::uuid, ${device.deviceId}, ${device.leaseEpoch}, ${e.seq},
        ${answeredAt}, ${now})
      ON CONFLICT ("attemptItemId") DO UPDATE SET
        "selectedOptionId" = EXCLUDED."selectedOptionId", "deviceId" = EXCLUDED."deviceId",
        "leaseEpoch" = EXCLUDED."leaseEpoch", "clientSeq" = EXCLUDED."clientSeq",
        "adjustedAnsweredAt" = EXCLUDED."adjustedAnsweredAt", "serverReceivedAt" = EXCLUDED."serverReceivedAt"
      WHERE EXCLUDED."leaseEpoch" > "AttemptAnswer"."leaseEpoch"
        OR (EXCLUDED."leaseEpoch" = "AttemptAnswer"."leaseEpoch" AND EXCLUDED."clientSeq" > "AttemptAnswer"."clientSeq")
      RETURNING 1 AS n`;
    if (rows.length > 0) {
      out.applied++;
      if (optionId !== null) out.appliedNonNull++;
    }
  }
  return out;
}

/**
 * Settle an attempt whose deadline plus grace has passed (G.8): AUTO_SUBMITTED with whatever was saved, or EXPIRED_EMPTY
 * with nothing. Ranked attempts are final now; unranked ones stay open to late sync until the sweeper finalizes them.
 */
async function autoSubmit(
  tx: Tx,
  a: AttemptCore,
  now: Date,
  settings: ExamSettings,
  masteryStreak: number,
): Promise<void> {
  const answered = await tx.attemptAnswer.count({
    where: { item: { attemptId: a.id }, selectedOptionId: { not: null } },
  });
  const at = new Date(Math.min(now.getTime(), a.deadlineAt.getTime() + graceMs(settings)));
  await tx.examAttempt.update({
    where: { id: a.id },
    data: {
      status: answered > 0 ? 'AUTO_SUBMITTED' : 'EXPIRED_EMPTY',
      submittedAt: at,
      submitSource: 'AUTO_SERVER_SWEEP',
      finalizedAt: a.exam.ranked ? now : null,
    },
    select: { id: true },
  });
  await event(tx, a.id, 'SUBMIT', { source: 'AUTO_SERVER_SWEEP', answered }, now);
  await scoreAttempt(tx, a.id, masteryStreak);
}

/** Lazy settle used by reads and writes that find an expired open attempt. */
async function settleExpired(prisma: PrismaClient, attemptId: string, now: Date): Promise<void> {
  const [settings, practice] = await Promise.all([
    loadExamSettings(prisma),
    loadPracticeSettings(prisma),
  ]);
  await prisma.$transaction(async (tx) => {
    const a = await lockAttempt(tx, attemptId);
    if (!a || a.status !== 'IN_PROGRESS') return;
    if (now.getTime() <= a.deadlineAt.getTime() + graceMs(settings)) return;
    await autoSubmit(tx, a, now, settings, practice.masteryStreak);
  }, TX_OPTS);
}

// ───────── save (POST /api/attempts/{id}/answers) ─────────

export async function saveAnswers(
  prisma: PrismaClient,
  user: AuthUser | null,
  attemptId: string,
  input: SaveAnswersInput,
  now: Date = new Date(),
): Promise<SaveOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const [settings, practice] = await Promise.all([
    loadExamSettings(prisma),
    loadPracticeSettings(prisma),
  ]);
  return prisma.$transaction(async (tx): Promise<SaveOutcome> => {
    const first = await lockAttempt(tx, attemptId);
    if (!first) return { status: 404, code: 'NOT_FOUND' };
    let a: AttemptCore = first;
    if (!authorize(user, 'exam.attempt', { ownerId: a.userId }).ok)
      return { status: 403, code: 'FORBIDDEN' };

    if (a.status === 'IN_PROGRESS' && now.getTime() > a.deadlineAt.getTime() + graceMs(settings)) {
      await autoSubmit(tx, a, now, settings, practice.masteryStreak);
      a = (await lockAttempt(tx, attemptId)) ?? a;
    }

    // Lease first (G.6): a stale device writes nothing but its audit event, even into a finished attempt.
    if (input.deviceId !== a.activeDeviceId || input.leaseEpoch !== a.leaseEpoch) {
      await event(tx, a.id, 'DEVICE_SUPERSEDED_WRITE', { entries: input.entries.length }, now);
      return { status: 409, code: 'DEVICE_SUPERSEDED' };
    }

    const maxSeq = input.entries.reduce((m, e) => Math.max(m, e.seq), 0);
    const reply = (applied: Applied | null): SaveOutcome => ({
      status: 200,
      body: saveResultSchema.parse({
        ackSeq: applied?.ackSeq ?? maxSeq,
        serverNow: iso(now),
        deadlineAt: iso(a.deadlineAt),
        status: a.status,
        rejected: applied?.rejected ?? [],
      }),
    });

    if (a.status === 'IN_PROGRESS') {
      return reply(await applyEntries(tx, a, input.entries, input, now, null));
    }

    // G.8 unranked late sync: only an auto-settled attempt inside the window, only answers given before the deadline.
    const inWindow =
      !a.exam.ranked &&
      a.finalizedAt === null &&
      (a.status === 'AUTO_SUBMITTED' || a.status === 'EXPIRED_EMPTY') &&
      now.getTime() <= a.deadlineAt.getTime() + settings.unrankedLateSyncSeconds * 1000;
    if (!inWindow) {
      await event(
        tx,
        a.id,
        'LATE_REJECTED',
        { entries: input.entries.length, status: a.status },
        now,
      );
      return reply({
        applied: 0,
        appliedNonNull: 0,
        ackSeq: maxSeq,
        rejected: input.entries.map((e) => ({ itemId: e.itemId, code: 'LATE' as const })),
      });
    }
    const late = await applyEntries(tx, a, input.entries, input, now, a.deadlineAt);
    const lateRejected = late.rejected.filter((r) => r.code === 'LATE').length;
    if (lateRejected > 0) await event(tx, a.id, 'LATE_REJECTED', { entries: lateRejected }, now);
    if (late.applied > 0) {
      const becomesAuto = a.status === 'EXPIRED_EMPTY' && late.appliedNonNull > 0;
      await tx.examAttempt.update({
        where: { id: a.id },
        data: {
          lateSyncApplied: true,
          ...(becomesAuto ? { status: 'AUTO_SUBMITTED' as const } : {}),
        },
        select: { id: true },
      });
      await event(tx, a.id, 'LATE_APPLIED', { applied: late.applied }, now);
      await scoreAttempt(tx, a.id, practice.masteryStreak);
      if (becomesAuto) a = { ...a, status: 'AUTO_SUBMITTED' };
    }
    return reply(late);
  }, TX_OPTS);
}

// ───────── submit (POST /api/attempts/{id}/submit) ─────────

export async function submitAttempt(
  prisma: PrismaClient,
  user: AuthUser | null,
  attemptId: string,
  input: SubmitInput,
  now: Date = new Date(),
): Promise<SubmitOutcome> {
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const [settings, practice] = await Promise.all([
    loadExamSettings(prisma),
    loadPracticeSettings(prisma),
  ]);
  return prisma.$transaction(async (tx): Promise<SubmitOutcome> => {
    const a = await lockAttempt(tx, attemptId);
    if (!a) return { status: 404, code: 'NOT_FOUND' };
    if (!authorize(user, 'exam.attempt', { ownerId: a.userId }).ok)
      return { status: 403, code: 'FORBIDDEN' };
    const done = (status: SubmitResultDTO['status']): SubmitOutcome => ({
      status: 200,
      body: submitResultSchema.parse({ attemptId: a.id, status, serverNow: iso(now) }),
    });

    // G.11: a second submit (retry after a timeout, double tap) returns the one existing result.
    if (a.status !== 'IN_PROGRESS') return done(a.status);

    if (now.getTime() > a.deadlineAt.getTime() + graceMs(settings)) {
      // Too late for the open attempt: settle it as the sweeper would. The device does not matter (G.7.1 #6).
      await autoSubmit(tx, a, now, settings, practice.masteryStreak);
      const after = await tx.examAttempt.findUniqueOrThrow({
        where: { id: a.id },
        select: { status: true },
      });
      return done(after.status === 'IN_PROGRESS' ? 'EXPIRED_EMPTY' : after.status);
    }
    if (input.deviceId !== a.activeDeviceId || input.leaseEpoch !== a.leaseEpoch) {
      await event(tx, a.id, 'DEVICE_SUPERSEDED_WRITE', { submit: true }, now);
      return { status: 409, code: 'DEVICE_SUPERSEDED' };
    }

    const applied = await applyEntries(tx, a, input.entries, input, now, null);
    const answered = await tx.attemptAnswer.count({
      where: { item: { attemptId: a.id }, selectedOptionId: { not: null } },
    });
    const byUser = input.reason === 'USER';
    const status = byUser ? 'SUBMITTED' : answered > 0 ? 'AUTO_SUBMITTED' : 'EXPIRED_EMPTY';
    await tx.examAttempt.update({
      where: { id: a.id },
      data: {
        status,
        submittedAt: now,
        submitSource: byUser ? 'USER' : 'AUTO_TIMER',
        submitIdempotencyKey: input.idempotencyKey,
        // A student's own submit is final; a timer submit of an unranked attempt may still late-sync (G.8).
        finalizedAt: byUser || a.exam.ranked ? now : null,
      },
      select: { id: true },
    });
    await event(tx, a.id, 'SUBMIT', { reason: input.reason, applied: applied.applied }, now);
    await scoreAttempt(tx, a.id, practice.masteryStreak);
    return done(status);
  }, TX_OPTS);
}

// ───────── sweeper (PRD G.8, every 60 s) ─────────

export interface SweepResult {
  autoSubmitted: number;
  finalized: number;
}

const SWEEP_BATCH = 100;

/**
 * Phase 1: IN_PROGRESS attempts past deadline + grace are auto-submitted (EXPIRED_EMPTY with nothing saved).
 * Phase 2: unranked auto-settled attempts past deadline + unrankedLateSyncSeconds get `finalizedAt`; they never reopen.
 */
export async function sweepExpiredAttempts(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<SweepResult> {
  const [settings, practice] = await Promise.all([
    loadExamSettings(prisma),
    loadPracticeSettings(prisma),
  ]);
  const cutoff = new Date(now.getTime() - graceMs(settings));
  const due = await prisma.examAttempt.findMany({
    where: { status: 'IN_PROGRESS', deadlineAt: { lt: cutoff } },
    select: { id: true },
    orderBy: { deadlineAt: 'asc' },
    take: SWEEP_BATCH,
  });
  let autoSubmitted = 0;
  for (const { id } of due) {
    await prisma.$transaction(async (tx) => {
      const a = await lockAttempt(tx, id);
      if (!a || a.status !== 'IN_PROGRESS') return; // submitted while we waited for the lock
      if (now.getTime() <= a.deadlineAt.getTime() + graceMs(settings)) return;
      await autoSubmit(tx, a, now, settings, practice.masteryStreak);
      autoSubmitted++;
    }, TX_OPTS);
  }
  const lateCutoff = new Date(now.getTime() - settings.unrankedLateSyncSeconds * 1000);
  const finalized = await prisma.examAttempt.updateMany({
    where: {
      status: { in: ['AUTO_SUBMITTED', 'EXPIRED_EMPTY'] },
      finalizedAt: null,
      deadlineAt: { lt: lateCutoff },
    },
    data: { finalizedAt: now },
  });
  return { autoSubmitted, finalized: finalized.count };
}
