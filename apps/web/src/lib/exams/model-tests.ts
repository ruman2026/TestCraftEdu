import { Prisma, highestRole, writeAudit, type PrismaClient } from '@hsc/db';
import {
  MODEL_TEST_PAGE_DEFAULT,
  MODEL_TEST_PAGE_MAX,
  MODEL_TEST_QUESTIONS_MAX,
  PICKER_PAGE_DEFAULT,
  PICKER_PAGE_MAX,
  modelTestEditorSchema,
  modelTestListSchema,
  pickerFiltersSchema,
  pickerPageSchema,
  type ModelTestEditorDTO,
  type ModelTestListDTO,
  type ModelTestResult,
  type ModelTestSettingsDTO,
  type PickerFiltersDTO,
  type PickerPageDTO,
  type PickerQueryInput,
} from '@/dto/admin/model-tests';
import { authorize, type AuthUser } from '../auth/authorize';
import { stemExcerpt } from '../questions/excerpt';
import { MODEL_TEST_ELIGIBLE_SQL } from './eligibility';

// Platform Model Tests (PRD C.9, D.6, G.1, G.12; UI ADM-23, ADM-24, OV-42, OV-43). Every function authorizes first
// (`exam.manage`), runs its write in ONE transaction that locks the exam row, and writes its AuditLog row inside it.
//
// Lifecycle moves forward only: DRAFT -> PUBLISHED -> CLOSED -> ARCHIVED (a DRAFT may also be archived). Settings and the
// question list change only while DRAFT; publishing pins every question's CURRENT version (immutable afterwards, also
// enforced by the examquestion_guard trigger of migration 0014). `examOnly` questions are allowed here and nowhere else
// (custom and board-paper exams, practice, search and sitemaps never see them: lib/exams/eligibility.ts).

type Tx = Prisma.TransactionClient;
type Db = PrismaClient | Tx;

export interface ModelTestActor {
  user: AuthUser;
  /** HMAC of the client IP (never the raw IP). */
  ipHash: string | null;
}

const TX = { timeout: 30_000, maxWait: 10_000 } as const;
const base = (a: ModelTestActor) => ({
  actorId: a.user.id,
  actorRole: highestRole(a.user.roles),
  ipHash: a.ipHash,
});
const can = (a: ModelTestActor) => authorize(a.user, 'exam.manage').ok;
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const dec = (d: Prisma.Decimal | number) => Number(d);

async function lockExam(tx: Tx, examId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM "Exam"
    WHERE id = ${examId}::uuid AND kind = 'MODEL_TEST' FOR UPDATE`;
  if (rows.length === 0) return null;
  return tx.exam.findUniqueOrThrow({
    where: { id: examId },
    select: {
      id: true,
      status: true,
      title: true,
      durationSeconds: true,
      marksPerCorrect: true,
      negativeMarksPerWrong: true,
      windowStartAt: true,
      windowEndAt: true,
      resultReleaseAt: true,
      ranked: true,
      requiredFeature: true,
    },
  });
}
type LockedExam = NonNullable<Awaited<ReturnType<typeof lockExam>>>;

/** Run `body` in a transaction on the locked exam; `draftOnly` refuses anything but a DRAFT before touching it. */
async function inExam<T extends Record<string, unknown> = Record<never, never>>(
  prisma: PrismaClient,
  actor: ModelTestActor,
  examId: string,
  draftOnly: boolean,
  body: (tx: Tx, exam: LockedExam) => Promise<ModelTestResult<T>>,
): Promise<ModelTestResult<T>> {
  if (!can(actor)) return { ok: false, error: 'forbidden' };
  return prisma.$transaction(async (tx) => {
    const exam = await lockExam(tx, examId);
    if (!exam) return { ok: false as const, error: 'not_found' as const };
    if (draftOnly && exam.status !== 'DRAFT')
      return { ok: false as const, error: 'not_draft' as const };
    return body(tx, exam);
  }, TX);
}

// ───────── read: ADM-23 list ─────────

export type ListOutcome =
  { status: 200; body: ModelTestListDTO } | { status: 403; code: 'FORBIDDEN' };

/** Keyset pagination on `id` (UUIDv7: newest first). No OFFSET (PRD L.3). */
export async function listModelTests(
  prisma: PrismaClient,
  user: AuthUser,
  opts: { cursor?: string | undefined; limit?: number | undefined } = {},
): Promise<ListOutcome> {
  if (!authorize(user, 'exam.manage').ok) return { status: 403, code: 'FORBIDDEN' };
  const limit = Math.min(Math.max(opts.limit ?? MODEL_TEST_PAGE_DEFAULT, 1), MODEL_TEST_PAGE_MAX);
  const rows = await prisma.exam.findMany({
    where: { kind: 'MODEL_TEST', ...(opts.cursor ? { id: { lt: opts.cursor } } : {}) },
    orderBy: { id: 'desc' },
    take: limit + 1,
    select: {
      id: true,
      title: true,
      status: true,
      windowStartAt: true,
      windowEndAt: true,
      ranked: true,
      requiredFeature: true,
      _count: { select: { questions: true, attempts: true } },
    },
  });
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    status: 200,
    body: modelTestListSchema.parse({
      items: page.map((e) => ({
        id: e.id,
        title: e.title,
        status: e.status,
        windowStartAt: iso(e.windowStartAt),
        windowEndAt: iso(e.windowEndAt),
        ranked: e.ranked,
        premium: e.requiredFeature !== null,
        questionCount: e._count.questions,
        attemptCount: e._count.attempts,
      })),
      nextCursor: rows.length > limit && last ? last.id : null,
    }),
  };
}

// ───────── read: ADM-24 editor ─────────

export type EditorOutcome =
  | { status: 200; body: ModelTestEditorDTO }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' };

export async function loadModelTestEditor(
  prisma: PrismaClient,
  user: AuthUser,
  examId: string,
): Promise<EditorOutcome> {
  if (!authorize(user, 'exam.manage').ok) return { status: 403, code: 'FORBIDDEN' };
  const exam = await prisma.exam.findFirst({
    where: { id: examId, kind: 'MODEL_TEST' },
    select: {
      id: true,
      status: true,
      title: true,
      durationSeconds: true,
      marksPerCorrect: true,
      negativeMarksPerWrong: true,
      ranked: true,
      shuffleQuestions: true,
      shuffleOptions: true,
      maxAttemptsPerUser: true,
      windowStartAt: true,
      windowEndAt: true,
      resultReleaseAt: true,
      requiredFeature: true,
      _count: { select: { attempts: true } },
      questions: {
        orderBy: { position: 'asc' },
        take: MODEL_TEST_QUESTIONS_MAX,
        select: {
          position: true,
          questionVersion: { select: { versionNo: true, stemSource: true } },
          question: {
            select: {
              publicCode: true,
              examOnly: true,
              status: true,
              isSample: true,
              type: true,
              ownerTeacherId: true,
              stimulusGroupId: true,
              stimulusOrder: true,
              currentVersion: { select: { versionNo: true } },
              mappings: {
                orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
                take: 1,
                select: {
                  chapter: {
                    select: {
                      nameBn: true,
                      paper: { select: { nameBn: true, subject: { select: { nameBn: true } } } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!exam) return { status: 404, code: 'NOT_FOUND' };
  return {
    status: 200,
    body: modelTestEditorSchema.parse({
      id: exam.id,
      status: exam.status,
      attemptCount: exam._count.attempts,
      settings: {
        title: exam.title,
        durationMinutes: Math.max(1, Math.round(exam.durationSeconds / 60)),
        marksPerCorrect: dec(exam.marksPerCorrect),
        negativeMarksPerWrong: dec(exam.negativeMarksPerWrong),
        ranked: exam.ranked,
        shuffleQuestions: exam.shuffleQuestions,
        shuffleOptions: exam.shuffleOptions,
        maxAttemptsPerUser: exam.maxAttemptsPerUser ?? 1,
        windowStartAt: iso(exam.windowStartAt),
        windowEndAt: iso(exam.windowEndAt),
        resultReleaseAt: iso(exam.resultReleaseAt),
        requiredFeature: exam.requiredFeature === 'MODEL_TEST_ACCESS' ? 'MODEL_TEST_ACCESS' : null,
      },
      questions: exam.questions.map((x) => {
        const q = x.question;
        const m = q.mappings[0];
        const current = q.currentVersion?.versionNo ?? x.questionVersion.versionNo;
        return {
          position: x.position,
          publicCode: q.publicCode,
          excerpt: stemExcerpt(x.questionVersion.stemSource),
          examOnly: q.examOnly,
          stimulusGroupId: q.stimulusGroupId,
          stimulusOrder: q.stimulusOrder,
          chapterLabel: m
            ? `${m.chapter.paper.subject.nameBn} · ${m.chapter.paper.nameBn} · ${m.chapter.nameBn}`
            : null,
          pinnedVersionNo: x.questionVersion.versionNo,
          outdated: current !== x.questionVersion.versionNo,
          eligible:
            q.status === 'PUBLISHED' &&
            !q.isSample &&
            q.type === 'MCQ' &&
            q.ownerTeacherId === null &&
            q.currentVersion !== null,
        };
      }),
    }),
  };
}

// ───────── write: draft management ─────────

export async function createModelTest(
  prisma: PrismaClient,
  actor: ModelTestActor,
  input: { title: string },
  now: Date = new Date(),
): Promise<ModelTestResult<{ examId: string }>> {
  if (!can(actor)) return { ok: false, error: 'forbidden' };
  return prisma.$transaction(async (tx) => {
    const created = await tx.exam.create({
      data: {
        kind: 'MODEL_TEST',
        ownerType: 'PLATFORM',
        createdById: actor.user.id,
        title: input.title,
        // Sensible starting values the editor shows and the admin changes before publishing; negative marking starts at 0
        // [LD-PENDING Q6: admin-set for model tests].
        durationSeconds: 25 * 60,
        marksPerCorrect: 1,
        negativeMarksPerWrong: 0,
        shuffleQuestions: true,
        shuffleOptions: true,
        ranked: false,
        maxAttemptsPerUser: 1,
        status: 'DRAFT',
        createdAt: now,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      ...base(actor),
      action: 'model_test.create',
      entityType: 'Exam',
      entityId: created.id,
      after: { title: input.title },
    });
    return { ok: true as const, examId: created.id };
  }, TX);
}

export function updateModelTest(
  prisma: PrismaClient,
  actor: ModelTestActor,
  examId: string,
  s: ModelTestSettingsDTO,
): Promise<ModelTestResult> {
  return inExam<Record<never, never>>(prisma, actor, examId, true, async (tx, exam) => {
    const d = (v: string | null) => (v === null ? null : new Date(v));
    await tx.exam.update({
      where: { id: exam.id },
      data: {
        title: s.title,
        durationSeconds: s.durationMinutes * 60,
        marksPerCorrect: s.marksPerCorrect,
        negativeMarksPerWrong: s.negativeMarksPerWrong,
        ranked: s.ranked,
        shuffleQuestions: s.shuffleQuestions,
        shuffleOptions: s.shuffleOptions,
        maxAttemptsPerUser: s.maxAttemptsPerUser,
        windowStartAt: d(s.windowStartAt),
        windowEndAt: d(s.windowEndAt),
        resultReleaseAt: d(s.resultReleaseAt),
        requiredFeature: s.requiredFeature,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      ...base(actor),
      action: 'model_test.update',
      entityType: 'Exam',
      entityId: exam.id,
      before: {
        title: exam.title,
        durationSeconds: exam.durationSeconds,
        ranked: exam.ranked,
        windowStartAt: iso(exam.windowStartAt),
        windowEndAt: iso(exam.windowEndAt),
        resultReleaseAt: iso(exam.resultReleaseAt),
      },
      after: s,
    });
    return { ok: true as const };
  });
}

interface Pos {
  id: string;
  questionId: string;
  position: number;
  gid: string | null;
  so: number | null;
}

/** The exam's rows in order, with each question's block info. */
async function rowsOf(tx: Tx, examId: string): Promise<Pos[]> {
  const rows = await tx.examQuestion.findMany({
    where: { examId },
    orderBy: { position: 'asc' },
    select: {
      id: true,
      questionId: true,
      position: true,
      question: { select: { stimulusGroupId: true, stimulusOrder: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    questionId: r.questionId,
    position: r.position,
    gid: r.question.stimulusGroupId,
    so: r.question.stimulusOrder,
  }));
}

/** Rewrite positions 1..n in the given order. `(examId, position)` is unique, so move out of the way first. */
async function renumber(tx: Tx, examId: string, orderedRowIds: string[]): Promise<void> {
  if (orderedRowIds.length === 0) return;
  await tx.$executeRaw`UPDATE "ExamQuestion" SET position = position + 1000000 WHERE "examId" = ${examId}::uuid`;
  await tx.$executeRaw`
    UPDATE "ExamQuestion" eq SET position = o.n
    FROM unnest(${orderedRowIds}::uuid[]) WITH ORDINALITY AS o(id, n)
    WHERE eq.id = o.id AND eq."examId" = ${examId}::uuid`;
}

/** Units of an ordered row list: a passage block is one unit (rows contiguous, in `stimulusOrder`). */
function unitsOf(rows: Pos[]): Pos[][] {
  const units: Pos[][] = [];
  for (const r of rows) {
    const prev = units[units.length - 1];
    if (r.gid !== null && prev && prev[0]?.gid === r.gid) prev.push(r);
    else units.push([r]);
  }
  return units;
}

/**
 * OV-42 "Add": questions by public code. A passage question brings its WHOLE block (every member, in `stimulusOrder`);
 * if any member is not exam-eligible the block is refused as a unit (PRD D.3.8, G.2). Already-added blocks are skipped.
 */
export function addQuestions(
  prisma: PrismaClient,
  actor: ModelTestActor,
  input: { examId: string; publicCodes: string[] },
): Promise<ModelTestResult<{ added: number }>> {
  return inExam<{ added: number }>(prisma, actor, input.examId, true, async (tx, exam) => {
    const picked = await tx.question.findMany({
      where: { publicCode: { in: input.publicCodes } },
      select: { id: true, publicCode: true, stimulusGroupId: true },
    });
    if (picked.length !== new Set(input.publicCodes).size)
      return { ok: false as const, error: 'not_found' as const };

    // Expand passage questions to their whole block.
    const groupIds = [
      ...new Set(picked.flatMap((p) => (p.stimulusGroupId ? [p.stimulusGroupId] : []))),
    ];
    const members = groupIds.length
      ? await tx.question.findMany({
          where: { stimulusGroupId: { in: groupIds } },
          orderBy: [{ stimulusGroupId: 'asc' }, { stimulusOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, publicCode: true, stimulusGroupId: true },
        })
      : [];
    const byGroup = new Map<string, { id: string; publicCode: string }[]>();
    for (const m of members) {
      if (!m.stimulusGroupId) continue;
      const list = byGroup.get(m.stimulusGroupId) ?? [];
      list.push(m);
      byGroup.set(m.stimulusGroupId, list);
    }
    const units: { gid: string | null; qs: { id: string; publicCode: string }[] }[] = [];
    const seenGroup = new Set<string>();
    const codeOrder = new Map(input.publicCodes.map((c, i) => [c, i]));
    for (const p of [...picked].sort(
      (a, b) => (codeOrder.get(a.publicCode) ?? 0) - (codeOrder.get(b.publicCode) ?? 0),
    )) {
      if (p.stimulusGroupId) {
        if (seenGroup.has(p.stimulusGroupId)) continue;
        seenGroup.add(p.stimulusGroupId);
        units.push({ gid: p.stimulusGroupId, qs: byGroup.get(p.stimulusGroupId) ?? [] });
      } else units.push({ gid: null, qs: [{ id: p.id, publicCode: p.publicCode }] });
    }

    const candidateIds = units.flatMap((u) => u.qs.map((q) => q.id));
    const eligible = await eligibleIds(tx, candidateIds);
    const bad = units.filter((u) => u.qs.some((q) => !eligible.has(q.id)));
    if (bad.length > 0) {
      const codes = bad.flatMap((u) =>
        u.qs.filter((q) => !eligible.has(q.id)).map((q) => q.publicCode),
      );
      return {
        ok: false as const,
        error: bad.some((u) => u.gid !== null)
          ? ('block_incomplete' as const)
          : ('ineligible' as const),
        codes,
      };
    }

    const existing = await rowsOf(tx, exam.id);
    const have = new Set(existing.map((r) => r.questionId));
    const fresh = units
      .map((u) => u.qs.filter((q) => !have.has(q.id)))
      .filter((qs) => qs.length > 0);
    const add = fresh.flat();
    if (existing.length + add.length > MODEL_TEST_QUESTIONS_MAX)
      return { ok: false as const, error: 'too_many' as const };
    if (add.length === 0) return { ok: true as const, added: 0 };

    const versions = await tx.question.findMany({
      where: { id: { in: add.map((q) => q.id) } },
      select: { id: true, currentVersionId: true },
    });
    const vOf = new Map(versions.map((v) => [v.id, v.currentVersionId]));
    const start = (existing[existing.length - 1]?.position ?? 0) + 1;
    await tx.examQuestion.createMany({
      data: add.map((q, i) => ({
        examId: exam.id,
        position: start + i,
        questionId: q.id,
        questionVersionId: vOf.get(q.id) as string, // eligibility guarantees a current version
        marks: exam.marksPerCorrect,
        negativeMarks: exam.negativeMarksPerWrong,
      })),
    });
    await writeAudit(tx, {
      ...base(actor),
      action: 'model_test.add_questions',
      entityType: 'Exam',
      entityId: exam.id,
      after: { added: add.map((q) => q.publicCode) },
    });
    return { ok: true as const, added: add.length };
  });
}

async function eligibleIds(db: Db, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT q.id::text AS id FROM "Question" q
    WHERE q.id = ANY(${ids}::uuid[]) AND ${MODEL_TEST_ELIGIBLE_SQL}`;
  return new Set(rows.map((r) => r.id));
}

/** Removes the question, and its whole passage block with it. */
export function removeQuestion(
  prisma: PrismaClient,
  actor: ModelTestActor,
  input: { examId: string; publicCode: string },
): Promise<ModelTestResult<{ removed: number }>> {
  return inExam<{ removed: number }>(prisma, actor, input.examId, true, async (tx, exam) => {
    const rows = await rowsOf(tx, exam.id);
    const q = await tx.question.findUnique({
      where: { publicCode: input.publicCode },
      select: { id: true },
    });
    const target = rows.find((r) => r.questionId === q?.id);
    if (!target) return { ok: false as const, error: 'not_found' as const };
    const drop = target.gid ? rows.filter((r) => r.gid === target.gid) : [target];
    await tx.examQuestion.deleteMany({ where: { id: { in: drop.map((r) => r.id) } } });
    const keep = rows.filter((r) => !drop.includes(r));
    await renumber(
      tx,
      exam.id,
      keep.map((r) => r.id),
    );
    await writeAudit(tx, {
      ...base(actor),
      action: 'model_test.remove_question',
      entityType: 'Exam',
      entityId: exam.id,
      after: { publicCode: input.publicCode, removed: drop.length },
    });
    return { ok: true as const, removed: drop.length };
  });
}

/** Moves a question (or its whole block) one unit up or down. */
export function moveQuestion(
  prisma: PrismaClient,
  actor: ModelTestActor,
  input: { examId: string; publicCode: string; direction: 'up' | 'down' },
): Promise<ModelTestResult> {
  return inExam<Record<never, never>>(prisma, actor, input.examId, true, async (tx, exam) => {
    const rows = await rowsOf(tx, exam.id);
    const q = await tx.question.findUnique({
      where: { publicCode: input.publicCode },
      select: { id: true },
    });
    const units = unitsOf(rows);
    const i = units.findIndex((u) => u.some((r) => r.questionId === q?.id));
    if (i < 0) return { ok: false as const, error: 'not_found' as const };
    const j = input.direction === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= units.length) return { ok: true as const };
    const next = [...units];
    const a = next[i];
    const b = next[j];
    if (!a || !b) return { ok: true as const };
    next[i] = b;
    next[j] = a;
    await renumber(
      tx,
      exam.id,
      next.flat().map((r) => r.id),
    );
    await writeAudit(tx, {
      ...base(actor),
      action: 'model_test.move_question',
      entityType: 'Exam',
      entityId: exam.id,
      after: { publicCode: input.publicCode, direction: input.direction },
    });
    return { ok: true as const };
  });
}

// ───────── write: OV-43 publish and the rest of the lifecycle ─────────

/**
 * OV-43. Inside one transaction on the locked exam: validate, re-pin EVERY question to its current version (and stamp the
 * exam's marks), flip DRAFT -> PUBLISHED and audit. From then on the list and the pinned versions never change.
 */
export function publishModelTest(
  prisma: PrismaClient,
  actor: ModelTestActor,
  examId: string,
  now: Date = new Date(),
): Promise<ModelTestResult<{ questionCount: number; repinned: number }>> {
  return inExam<{ questionCount: number; repinned: number }>(
    prisma,
    actor,
    examId,
    false,
    async (tx, exam) => {
      if (exam.status !== 'DRAFT') return { ok: false as const, error: 'bad_transition' as const };
      if (exam.durationSeconds <= 0 || exam.title.trim() === '')
        return { ok: false as const, error: 'invalid' as const };
      if (
        (exam.windowStartAt && exam.windowEndAt && exam.windowStartAt >= exam.windowEndAt) ||
        (exam.windowEndAt && exam.windowEndAt <= now)
      )
        return { ok: false as const, error: 'bad_window' as const };

      const rows = await tx.examQuestion.findMany({
        where: { examId: exam.id },
        orderBy: { position: 'asc' },
        select: {
          id: true,
          questionId: true,
          questionVersionId: true,
          question: {
            select: {
              publicCode: true,
              currentVersionId: true,
              stimulusGroupId: true,
              stimulusOrder: true,
            },
          },
        },
      });
      if (rows.length === 0) return { ok: false as const, error: 'no_questions' as const };

      const eligible = await eligibleIds(
        tx,
        rows.map((r) => r.questionId),
      );
      const gone = rows.filter((r) => !eligible.has(r.questionId));
      if (gone.length > 0)
        return {
          ok: false as const,
          error: 'ineligible' as const,
          codes: gone.map((r) => r.question.publicCode),
        };

      // Blocks stay whole: every member of every passage present, contiguous, in stimulusOrder.
      const groupIds = [
        ...new Set(
          rows.flatMap((r) => (r.question.stimulusGroupId ? [r.question.stimulusGroupId] : [])),
        ),
      ];
      if (groupIds.length > 0) {
        const totals = await tx.question.groupBy({
          by: ['stimulusGroupId'],
          where: { stimulusGroupId: { in: groupIds } },
          _count: { _all: true },
        });
        const total = new Map(totals.map((t) => [t.stimulusGroupId, t._count._all]));
        const broken: string[] = [];
        for (const gid of groupIds) {
          const mine = rows.filter((r) => r.question.stimulusGroupId === gid);
          const first = rows.indexOf(mine[0] as (typeof rows)[number]);
          const contiguous = mine.every((r, i) => rows[first + i] === r);
          const ordered = mine.every(
            (r, i) =>
              i === 0 ||
              (r.question.stimulusOrder ?? 0) >= (mine[i - 1]?.question.stimulusOrder ?? 0),
          );
          if (mine.length !== total.get(gid) || !contiguous || !ordered)
            broken.push(...mine.map((r) => r.question.publicCode));
        }
        if (broken.length > 0)
          return { ok: false as const, error: 'block_incomplete' as const, codes: broken };
      }

      // Pin: every row to its question's current version, marks from the exam (done while still DRAFT: the guard trigger
      // refuses any ExamQuestion write once the exam is published).
      const repinned = rows.filter(
        (r) => r.question.currentVersionId !== r.questionVersionId,
      ).length;
      await tx.$executeRaw`
      UPDATE "ExamQuestion" eq
      SET "questionVersionId" = q."currentVersionId", marks = ${exam.marksPerCorrect}, "negativeMarks" = ${exam.negativeMarksPerWrong}
      FROM "Question" q
      WHERE eq."examId" = ${exam.id}::uuid AND q.id = eq."questionId"`;
      await tx.exam.update({
        where: { id: exam.id },
        data: { status: 'PUBLISHED' },
        select: { id: true },
      });
      await writeAudit(tx, {
        ...base(actor),
        action: 'model_test.publish',
        entityType: 'Exam',
        entityId: exam.id,
        before: { status: 'DRAFT' },
        after: {
          status: 'PUBLISHED',
          questionCount: rows.length,
          repinned,
          ranked: exam.ranked,
          windowStartAt: iso(exam.windowStartAt),
          windowEndAt: iso(exam.windowEndAt),
          resultReleaseAt: iso(exam.resultReleaseAt),
          requiredFeature: exam.requiredFeature,
        },
      });
      return { ok: true as const, questionCount: rows.length, repinned };
    },
  );
}

const NEXT: Record<'close' | 'archive', { from: readonly string[]; to: 'CLOSED' | 'ARCHIVED' }> = {
  close: { from: ['PUBLISHED'], to: 'CLOSED' },
  archive: { from: ['DRAFT', 'CLOSED'], to: 'ARCHIVED' },
};

/** PUBLISHED -> CLOSED (no new attempts; running ones finish) and DRAFT/CLOSED -> ARCHIVED. */
export function transitionModelTest(
  prisma: PrismaClient,
  actor: ModelTestActor,
  examId: string,
  step: 'close' | 'archive',
): Promise<ModelTestResult> {
  return inExam<Record<never, never>>(prisma, actor, examId, false, async (tx, exam) => {
    const rule = NEXT[step];
    if (!rule.from.includes(exam.status))
      return { ok: false as const, error: 'bad_transition' as const };
    await tx.exam.update({
      where: { id: exam.id },
      data: { status: rule.to },
      select: { id: true },
    });
    await writeAudit(tx, {
      ...base(actor),
      action: `model_test.${step}`,
      entityType: 'Exam',
      entityId: exam.id,
      before: { status: exam.status },
      after: { status: rule.to },
    });
    return { ok: true as const };
  });
}

// ───────── read: OV-42 picker ─────────

export type PickerOutcome =
  | { status: 200; body: PickerPageDTO }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' };

/**
 * Eligible questions for the drawer: published MCQs with an answer key, `examOnly` ones included (and filterable). The
 * stem excerpt is all that is read; no answer-bearing table is touched. Keyset pagination on `id`.
 */
export async function searchPickerQuestions(
  prisma: PrismaClient,
  user: AuthUser,
  input: PickerQueryInput,
): Promise<PickerOutcome> {
  if (!authorize(user, 'exam.manage').ok) return { status: 403, code: 'FORBIDDEN' };
  const exam = await prisma.exam.findFirst({
    where: { id: input.examId, kind: 'MODEL_TEST' },
    select: { id: true },
  });
  if (!exam) return { status: 404, code: 'NOT_FOUND' };
  const limit = Math.min(input.limit ?? PICKER_PAGE_DEFAULT, PICKER_PAGE_MAX);

  const and: Prisma.Sql[] = [MODEL_TEST_ELIGIBLE_SQL];
  if (input.scope === 'only') and.push(Prisma.sql`q."examOnly" = true`);
  if (input.scope === 'exclude') and.push(Prisma.sql`q."examOnly" = false`);
  if (input.cursor) and.push(Prisma.sql`q.id > ${input.cursor}::uuid`);
  if (input.q) {
    const like = `%${input.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    and.push(
      Prisma.sql`(q."publicCode" = ${input.q.toUpperCase()} OR EXISTS (
        SELECT 1 FROM "QuestionVersion" v WHERE v.id = q."currentVersionId" AND v."stemSource" ILIKE ${like}))`,
    );
  }
  const map: Prisma.Sql[] = [];
  if (input.topicId) map.push(Prisma.sql`m."topicId" = ${input.topicId}::uuid`);
  if (input.chapterId) map.push(Prisma.sql`m."chapterId" = ${input.chapterId}::uuid`);
  if (input.paperId) map.push(Prisma.sql`c."paperId" = ${input.paperId}::uuid`);
  if (input.subject) map.push(Prisma.sql`s.code = ${input.subject}`);
  if (map.length > 0)
    and.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "QuestionAcademicMapping" m
      JOIN "Chapter" c ON c.id = m."chapterId"
      JOIN "Paper" p ON p.id = c."paperId"
      JOIN "Subject" s ON s.id = p."subjectId"
      WHERE m."questionId" = q.id AND ${Prisma.join(map, ' AND ')})`);

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT q.id::text AS id FROM "Question" q
    WHERE ${Prisma.join(and, ' AND ')}
    ORDER BY q.id ASC
    LIMIT ${limit + 1}`;
  const page = rows.slice(0, limit).map((r) => r.id);
  const found = page.length
    ? await prisma.question.findMany({
        where: { id: { in: page } },
        select: {
          id: true,
          publicCode: true,
          examOnly: true,
          stimulusGroupId: true,
          currentVersion: { select: { stemSource: true } },
          mappings: {
            orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
            take: 1,
            select: {
              chapter: {
                select: {
                  nameBn: true,
                  paper: { select: { nameBn: true, subject: { select: { nameBn: true } } } },
                },
              },
            },
          },
        },
      })
    : [];
  const groupIds = [
    ...new Set(found.flatMap((q) => (q.stimulusGroupId ? [q.stimulusGroupId] : []))),
  ];
  const sizes = groupIds.length
    ? await prisma.question.groupBy({
        by: ['stimulusGroupId'],
        where: { stimulusGroupId: { in: groupIds } },
        _count: { _all: true },
      })
    : [];
  const sizeOf = new Map(sizes.map((s) => [s.stimulusGroupId, s._count._all]));
  const added = new Set(
    (
      await prisma.examQuestion.findMany({
        where: { examId: exam.id, questionId: { in: page } },
        select: { questionId: true },
      })
    ).map((r) => r.questionId),
  );
  const byId = new Map(found.map((q) => [q.id, q]));
  const items = page.flatMap((id) => {
    const q = byId.get(id);
    if (!q?.currentVersion) return [];
    const m = q.mappings[0];
    return [
      {
        publicCode: q.publicCode,
        excerpt: stemExcerpt(q.currentVersion.stemSource),
        examOnly: q.examOnly,
        chapterLabel: m
          ? `${m.chapter.paper.subject.nameBn} · ${m.chapter.paper.nameBn} · ${m.chapter.nameBn}`
          : null,
        stimulusGroupId: q.stimulusGroupId,
        blockSize: q.stimulusGroupId ? (sizeOf.get(q.stimulusGroupId) ?? 1) : 1,
        alreadyAdded: added.has(id),
      },
    ];
  });
  const last = page[page.length - 1];
  return {
    status: 200,
    body: pickerPageSchema.parse({
      items,
      nextCursor: rows.length > limit && last ? last : null,
    }),
  };
}

/** Subject / paper / chapter / টাইপ (topic) choices for the picker filters. */
export async function loadPickerFilters(
  prisma: PrismaClient,
  user: AuthUser,
): Promise<PickerFiltersDTO | null> {
  if (!authorize(user, 'exam.manage').ok) return null;
  const subjects = await prisma.subject.findMany({
    where: { status: { not: 'ARCHIVED' } },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    select: {
      code: true,
      nameBn: true,
      papers: {
        where: { status: { not: 'ARCHIVED' } },
        orderBy: [{ sortOrder: 'asc' }, { paperNo: 'asc' }],
        select: {
          id: true,
          nameBn: true,
          chapters: {
            where: { status: { not: 'ARCHIVED' } },
            orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
            select: {
              id: true,
              nameBn: true,
              topics: {
                where: { status: { not: 'ARCHIVED' } },
                orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
                select: { id: true, nameBn: true },
              },
            },
          },
        },
      },
    },
  });
  return pickerFiltersSchema.parse({
    subjects: subjects.map((s) => ({ code: s.code, nameBn: s.nameBn })),
    papers: subjects.flatMap((s) =>
      s.papers.map((p) => ({ id: p.id, subjectCode: s.code, nameBn: p.nameBn })),
    ),
    chapters: subjects.flatMap((s) =>
      s.papers.flatMap((p) =>
        p.chapters.map((c) => ({ id: c.id, paperId: p.id, nameBn: c.nameBn })),
      ),
    ),
    topics: subjects.flatMap((s) =>
      s.papers.flatMap((p) =>
        p.chapters.flatMap((c) =>
          c.topics.map((t) => ({ id: t.id, chapterId: c.id, nameBn: t.nameBn })),
        ),
      ),
    ),
  });
}
