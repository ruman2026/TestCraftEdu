import { highestRole, writeAudit, type Prisma, type PrismaClient } from '@hsc/db';
import type { Tx } from '@/lib/academic/nodes';
import { createLogger, errorFields } from '@hsc/runtime';
import { authorize, type AuthUser } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { loadAuthUser } from '@/lib/auth/user-context';
import { refreshQuestionSearch } from '@/lib/questions/search';
import type { BatchCountsWithMessages, IResult } from './batch';

// Import rollback (PRD E.8 step 6, J.6, N.4.1 fix #6). One transaction per question or version. A question or
// version that anything refers to is archived or kept, never deleted; the privileged SQL functions only run
// for the unreferenced ones, and a missed reference still fails on its foreign key and rolls back.

const TX = { timeout: 60_000, maxWait: 10_000 } as const;

// ───────── reference checks: the one place Phase 2/3 slices plug into ─────────

/** Counts rows that make a question or a version "referenced". 0 = free to delete. */
export interface ReferenceCheck {
  /** Stable id used in the report and in tests. */
  id: string;
  /** The table(s) this check covers; the guard test compares them with every foreign key into Question/QuestionVersion. */
  tables: readonly string[];
  /** Plain-language reason shown in the rollback preview and report ("used in 3 exam attempts"). */
  describe: (count: number) => string;
  count: (tx: Tx, subjectId: string, batchId: string) => Promise<number>;
}

/** Every table a registered check covers (for the guard test). */
export function coveredReferenceTables(): string[] {
  return [
    ...new Set([...questionChecks.values(), ...versionChecks.values()].flatMap((c) => c.tables)),
  ];
}

const questionChecks = new Map<string, ReferenceCheck>();
const versionChecks = new Map<string, ReferenceCheck>();

/** A question the batch created is referenced if any registered check counts a row for it. */
export function registerQuestionReferenceCheck(c: ReferenceCheck): void {
  questionChecks.set(c.id, c);
}
/** A version the batch added to an existing question is referenced if any registered check counts a row. */
export function registerVersionReferenceCheck(c: ReferenceCheck): void {
  versionChecks.set(c.id, c);
}

/** Phase 2/3 tables E.8 names; each registers its check in its own slice (see the guard test). */
export const PENDING_REFERENCE_TABLES: readonly string[] = [
  'TeacherPaperItem',
  'PaperSnapshotSet',
];

const n = (rows: Array<{ n: bigint }>): number => Number(rows[0]?.n ?? 0);

// Phase 1 checks (the tables that exist today).
registerQuestionReferenceCheck({
  id: 'appearance-other-batch',
  tables: ['QuestionAppearance'],
  describe: (c) => `appears in ${c} paper(s) added outside this import`,
  count: async (tx, questionId, batchId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "QuestionAppearance"
      WHERE "questionId" = ${questionId}::uuid AND "importBatchId" IS DISTINCT FROM ${batchId}::uuid`,
    ),
});
registerQuestionReferenceCheck({
  id: 'family-other-batch',
  tables: ['FamilyMember'],
  describe: () => 'was added to a family outside this import',
  count: async (tx, questionId, batchId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "FamilyMember"
      WHERE "questionId" = ${questionId}::uuid AND "importBatchId" IS DISTINCT FROM ${batchId}::uuid`,
    ),
});
registerQuestionReferenceCheck({
  id: 'version-other-batch',
  tables: ['QuestionVersion'],
  describe: (c) => `has ${c} version(s) added outside this import`,
  count: async (tx, questionId, batchId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "QuestionVersion"
      WHERE "questionId" = ${questionId}::uuid AND "importBatchId" IS DISTINCT FROM ${batchId}::uuid`,
    ),
});
registerQuestionReferenceCheck({
  id: 'stimulus-shared',
  tables: ['Question'],
  describe: () => 'its passage is shared with a question outside this import',
  count: async (tx, questionId, batchId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "Question" q
      WHERE q."stimulusGroupId" = (SELECT "stimulusGroupId" FROM "Question" WHERE id = ${questionId}::uuid)
        AND q.id <> ${questionId}::uuid
        AND NOT EXISTS (SELECT 1 FROM "QuestionVersion" v WHERE v."questionId" = q.id
                        AND v."versionNo" = 1 AND v."importBatchId" = ${batchId}::uuid)`,
    ),
});

registerVersionReferenceCheck({
  id: 'appearance-prints-version',
  tables: ['QuestionAppearance'],
  describe: (c) => `is the printed wording of ${c} paper appearance(s) added outside this import`,
  count: async (tx, versionId, batchId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "QuestionAppearance"
      WHERE "printedVersionId" = ${versionId}::uuid AND "importBatchId" IS DISTINCT FROM ${batchId}::uuid`,
    ),
});
registerVersionReferenceCheck({
  id: 'later-version',
  tables: ['QuestionVersion'],
  describe: () => 'a later version exists',
  count: async (tx, versionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "QuestionVersion" v
      JOIN "QuestionVersion" me ON me.id = ${versionId}::uuid
      WHERE v."questionId" = me."questionId" AND v."versionNo" > me."versionNo"`,
    ),
});

// P2-S1a: the exam core tables (ExamQuestion, AttemptItem) pin questions and exact versions (PRD G, E.8).
registerQuestionReferenceCheck({
  id: 'exam-question',
  tables: ['ExamQuestion'],
  describe: (c) => `is placed in ${c} exam(s)`,
  count: async (tx, questionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "ExamQuestion" WHERE "questionId" = ${questionId}::uuid`,
    ),
});
registerQuestionReferenceCheck({
  id: 'attempt-item',
  tables: ['AttemptItem'],
  describe: (c) => `was answered in ${c} exam attempt(s)`,
  count: async (tx, questionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "AttemptItem" WHERE "questionId" = ${questionId}::uuid`,
    ),
});
registerVersionReferenceCheck({
  id: 'exam-question-version',
  tables: ['ExamQuestion'],
  describe: (c) => `is pinned in ${c} exam(s)`,
  count: async (tx, versionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "ExamQuestion" WHERE "questionVersionId" = ${versionId}::uuid`,
    ),
});
registerVersionReferenceCheck({
  id: 'attempt-item-version',
  tables: ['AttemptItem'],
  describe: (c) => `is pinned in ${c} exam attempt(s)`,
  count: async (tx, versionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "AttemptItem" WHERE "questionVersionId" = ${versionId}::uuid`,
    ),
});

// P2-S6a: a correction notice points at the later version that corrected an attempt's key; an answer pins an option.
registerVersionReferenceCheck({
  id: 'attempt-correction-notice',
  tables: ['AttemptCorrectionNotice'],
  describe: (c) => `is the correcting version in ${c} attempt notice(s)`,
  count: async (tx, versionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "AttemptCorrectionNotice" WHERE "newVersionId" = ${versionId}::uuid`,
    ),
});
registerVersionReferenceCheck({
  id: 'attempt-answer-option',
  tables: ['AttemptAnswer'],
  describe: (c) => `has an option chosen in ${c} exam answer(s)`,
  count: async (tx, versionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "AttemptAnswer" a JOIN "McqOption" o ON o.id = a."selectedOptionId" WHERE o."questionVersionId" = ${versionId}::uuid`,
    ),
});

// P2-S2: practice state and My Mistakes reference the question; practice state also pins the version (and one of
// its options) the last answer was given on (PRD D.5, E.8).
registerQuestionReferenceCheck({
  id: 'user-question-state',
  tables: ['UserQuestionState'],
  describe: (c) => `was practised by ${c} student(s)`,
  count: async (tx, questionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "UserQuestionState" WHERE "questionId" = ${questionId}::uuid`,
    ),
});
registerQuestionReferenceCheck({
  id: 'mistake-entry',
  tables: ['MistakeEntry'],
  describe: (c) => `is in ${c} student(s)' mistake notebook`,
  count: async (tx, questionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "MistakeEntry" WHERE "questionId" = ${questionId}::uuid`,
    ),
});
// P2-S4: a bookmark references the Question (PRD C.6, E.8).
registerQuestionReferenceCheck({
  id: 'bookmark',
  tables: ['Bookmark'],
  describe: (c) => `is bookmarked by ${c} student(s)`,
  count: async (tx, questionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "Bookmark" WHERE "questionId" = ${questionId}::uuid`,
    ),
});
// P2-S5: a mistake report pins the Question and the exact version reported (PRD C.8, E.8).
registerQuestionReferenceCheck({
  id: 'mistake-report',
  tables: ['MistakeReport'],
  describe: (c) => `has ${c} mistake report(s)`,
  count: async (tx, questionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "MistakeReport" WHERE "questionId" = ${questionId}::uuid`,
    ),
});
registerVersionReferenceCheck({
  id: 'mistake-report-version',
  tables: ['MistakeReport'],
  describe: (c) => `was reported by ${c} student(s)`,
  count: async (tx, versionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "MistakeReport" WHERE "questionVersionId" = ${versionId}::uuid OR "fixedInVersionId" = ${versionId}::uuid`,
    ),
});
registerVersionReferenceCheck({
  id: 'user-question-state-version',
  tables: ['UserQuestionState'],
  describe: (c) => `holds the last practice answer of ${c} student(s)`,
  count: async (tx, versionId) =>
    n(
      await tx.$queryRaw`SELECT count(*)::bigint AS n FROM "UserQuestionState" WHERE "lastVersionId" = ${versionId}::uuid`,
    ),
});

export interface Reason {
  check: string;
  text: string;
}

async function reasonsFor(
  tx: Tx,
  checks: Map<string, ReferenceCheck>,
  subjectId: string,
  batchId: string,
): Promise<Reason[]> {
  const out: Reason[] = [];
  for (const c of checks.values()) {
    const count = await c.count(tx, subjectId, batchId);
    if (count > 0) out.push({ check: c.id, text: c.describe(count) });
  }
  return out;
}

export const questionReasons = (tx: Tx, questionId: string, batchId: string) =>
  reasonsFor(tx, questionChecks, questionId, batchId);
export const versionReasons = (tx: Tx, versionId: string, batchId: string) =>
  reasonsFor(tx, versionChecks, versionId, batchId);

// ───────── preview (OV-05) ─────────

export type RollbackOutcome =
  'DELETED' | 'ARCHIVED' | 'VERSION_DELETED' | 'VERSION_KEPT' | 'LINKS_KEPT' | 'NOTHING' | 'FAILED';

export interface RollbackItem {
  rowIndex: number;
  importKey: string;
  questionCode: string | null;
  outcome: RollbackOutcome;
  reasons: Reason[];
}

export interface RollbackPreview {
  deleted: number;
  archived: number;
  versionsDeleted: number;
  versionsKept: number;
  items: RollbackItem[];
}

/** What rollback would do per row, without writing. Same decision code as the job. */
export async function previewRollback(
  prisma: PrismaClient,
  user: AuthUser,
  batchId: string,
): Promise<IResult<{ preview: RollbackPreview }>> {
  if (!authorize(user, 'import.run').ok) throw new DomainError('FORBIDDEN');
  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { status: true },
  });
  if (!batch) return { ok: false, error: 'not_found' };
  if (batch.status !== 'COMMITTED' && batch.status !== 'PARTIAL')
    return { ok: false, error: 'wrong_status' };
  const rows = await prisma.importRow.findMany({
    where: {
      batchId,
      action: { in: ['CREATE', 'NEW_VERSION', 'METADATA_ONLY'] },
      questionId: { not: null },
    },
    orderBy: { rowIndex: 'asc' },
    select: {
      rowIndex: true,
      importKey: true,
      action: true,
      questionId: true,
      versionId: true,
      questionCode: true,
    },
  });
  const items: RollbackItem[] = [];
  for (const r of rows) items.push(await decide(prisma, batchId, r));
  const count = (o: RollbackOutcome) => items.filter((i) => i.outcome === o).length;
  return {
    ok: true,
    preview: {
      deleted: count('DELETED'),
      archived: count('ARCHIVED'),
      versionsDeleted: count('VERSION_DELETED'),
      versionsKept: count('VERSION_KEPT'),
      items,
    },
  };
}

interface RowRef {
  rowIndex: number;
  importKey: string;
  action: string;
  questionId: string | null;
  versionId: string | null;
  questionCode: string | null;
}

async function decide(tx: Tx, batchId: string, r: RowRef): Promise<RollbackItem> {
  const base = { rowIndex: r.rowIndex, importKey: r.importKey, questionCode: r.questionCode };
  if (!r.questionId) return { ...base, outcome: 'NOTHING', reasons: [] };
  if (r.action === 'METADATA_ONLY') return { ...base, outcome: 'LINKS_KEPT', reasons: [] };
  if (r.action === 'CREATE') {
    const reasons = await questionReasons(tx, r.questionId, batchId);
    return { ...base, outcome: reasons.length ? 'ARCHIVED' : 'DELETED', reasons };
  }
  if (!r.versionId) return { ...base, outcome: 'NOTHING', reasons: [] };
  const reasons = await versionReasons(tx, r.versionId, batchId);
  return { ...base, outcome: reasons.length ? 'VERSION_KEPT' : 'VERSION_DELETED', reasons };
}

// ───────── the job ─────────

export async function beginRollback(
  prisma: PrismaClient,
  user: AuthUser,
  batchId: string,
): Promise<IResult<Record<never, never>>> {
  if (!authorize(user, 'import.run').ok) throw new DomainError('FORBIDDEN');
  const b = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { status: true },
  });
  if (!b) return { ok: false, error: 'not_found' };
  if (b.status !== 'COMMITTED' && b.status !== 'PARTIAL')
    return { ok: false, error: 'wrong_status' };
  await writeAudit(prisma, {
    actorId: user.id,
    actorRole: highestRole(user.roles),
    ipHash: null,
    action: 'import.rollback.start',
    entityType: 'ImportBatch',
    entityId: batchId,
  });
  return { ok: true };
}

const asJson = (v: unknown) => v as Prisma.InputJsonValue;

export async function runRollback(
  prisma: PrismaClient,
  batchId: string,
  requestedById: string,
): Promise<void> {
  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { status: true, counts: true },
  });
  if (!batch || (batch.status !== 'COMMITTED' && batch.status !== 'PARTIAL')) return;
  const user = await loadAuthUser(prisma, requestedById);
  if (!user || !authorize(user, 'import.run').ok) return;
  const rows = await prisma.importRow.findMany({
    where: {
      batchId,
      action: { in: ['CREATE', 'NEW_VERSION', 'METADATA_ONLY'] },
      questionId: { not: null },
    },
    orderBy: { rowIndex: 'desc' }, // newest versions first
    select: {
      id: true,
      rowIndex: true,
      importKey: true,
      action: true,
      questionId: true,
      versionId: true,
      questionCode: true,
    },
  });
  let failed = 0;
  for (const r of rows) {
    let item: RollbackItem;
    try {
      item = await prisma.$transaction(async (tx) => {
        if (r.questionId)
          await tx.$queryRaw`SELECT id FROM "Question" WHERE id = ${r.questionId}::uuid FOR UPDATE`;
        const exists = r.questionId
          ? await tx.question.findUnique({ where: { id: r.questionId }, select: { id: true } })
          : null;
        if (!exists)
          return {
            rowIndex: r.rowIndex,
            importKey: r.importKey,
            questionCode: r.questionCode,
            outcome: 'NOTHING' as const,
            reasons: [],
          };
        const d = await decide(tx, batchId, r);
        if (d.outcome === 'DELETED') {
          await tx.$executeRaw`SELECT rollback_delete_question(${r.questionId}::uuid, ${batchId}::uuid)`;
        } else if (d.outcome === 'ARCHIVED') {
          await tx.question.update({
            where: { id: r.questionId as string },
            data: { status: 'ARCHIVED' },
          });
          await refreshQuestionSearch(r.questionId as string, tx);
        } else if (d.outcome === 'VERSION_DELETED') {
          await tx.$executeRaw`SELECT rollback_delete_version(${r.versionId}::uuid, ${batchId}::uuid)`;
          await refreshQuestionSearch(r.questionId as string, tx);
        }
        await writeAudit(tx, {
          actorId: user.id,
          actorRole: highestRole(user.roles),
          ipHash: null,
          action: `import.rollback.${d.outcome.toLowerCase()}`,
          entityType: 'Question',
          entityId: r.questionId as string,
          after: { batchId, importKey: r.importKey, reasons: d.reasons.map((x) => x.check) },
        });
        return d;
      }, TX);
    } catch (e) {
      failed++;
      createLogger({ service: 'worker' }).error('import rollback row failed', errorFields(e));
      item = {
        rowIndex: r.rowIndex,
        importKey: r.importKey,
        questionCode: r.questionCode,
        outcome: 'FAILED',
        reasons: [{ check: 'error', text: 'could not be rolled back; try again' }],
      };
    }
    await prisma.importRow.update({
      where: { id: r.id },
      data: {
        rollbackResult: asJson({ outcome: item.outcome, reasons: item.reasons.map((x) => x.text) }),
      },
    });
  }

  // Passages created by the batch go last, and only if nothing references them any more.
  const groups = await prisma.stimulusGroup.findMany({
    where: { importBatchId: batchId },
    select: { id: true },
  });
  for (const g of groups)
    await prisma
      .$transaction(
        (tx) => tx.$queryRaw`SELECT rollback_delete_stimulus(${g.id}::uuid, ${batchId}::uuid)`,
        TX,
      )
      .catch(() => undefined);

  const counts = {
    ...(batch.counts as unknown as BatchCountsWithMessages),
    rollbackFailed: failed,
  } as unknown;
  if (failed === 0) {
    await prisma.importPayload.deleteMany({ where: { batchId } });
    await prisma.importBatch.update({
      where: { id: batchId },
      data: { status: 'ROLLED_BACK', rolledBackAt: new Date(), counts: asJson(counts) },
    });
  } else {
    await prisma.importBatch.update({ where: { id: batchId }, data: { counts: asJson(counts) } });
  }
  await writeAudit(prisma, {
    actorId: user.id,
    actorRole: highestRole(user.roles),
    ipHash: null,
    action: 'import.rollback.finish',
    entityType: 'ImportBatch',
    entityId: batchId,
    after: { failed },
  });
}
