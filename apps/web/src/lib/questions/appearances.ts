import { uuidv7, writeAudit, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import {
  TX_OPTIONS,
  assertCan,
  auditBase,
  lfail,
  lockExamSource,
  lockQuestion,
  mapLinkDbError,
  parseInput,
  uuid,
  type LResult,
} from './links-common';
import { refreshQuestionSearch } from './search';
import { assertQuestionScope, assertSubjectScope } from './scope';
import type { QuestionActor } from './service';

// Question appearances (PRD D.4.3): "this question was printed in that paper". Editors add appearances to
// EXISTING sources (C.0); they never create sources. Appearances never version a question.

const label = z.string().trim().min(1).max(40);
const fields = {
  questionNumberLabel: label,
  sortKey: z.number().int().min(1).max(10_000),
  marks: z.number().min(0).max(1000).nullable().optional(),
  citation: z.string().trim().min(1).max(500).nullable().optional(),
  verificationStatus: z.enum(['UNVERIFIED', 'HUMAN_CHECKED', 'VERIFIED']).optional(),
};
const addSchema = z.strictObject({
  questionId: uuid,
  examSourceId: uuid,
  /** Defaults to the question's current version: "the wording that matches print at import time". */
  printedVersionId: uuid.optional(),
  importBatchId: uuid.nullable().optional(),
  ...fields,
});
const updateSchema = z.strictObject({
  appearanceId: uuid,
  questionNumberLabel: fields.questionNumberLabel.optional(),
  sortKey: fields.sortKey.optional(),
  marks: fields.marks,
  citation: fields.citation,
  verificationStatus: fields.verificationStatus,
});
const removeSchema = z.strictObject({ appearanceId: uuid });
const reorderSchema = z.strictObject({
  examSourceId: uuid,
  /** The new complete order of the source's appearances; sort keys become 1..n in this order. */
  appearanceIds: z.array(uuid).min(1).max(1000),
});

export async function addAppearance(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ appearanceId: string }>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(addSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      await lockQuestion(tx, d.questionId);
      await lockExamSource(tx, d.examSourceId);
      await assertQuestionScope(tx, actor, d.questionId, 'question.edit');
      const q = await tx.question.findUnique({
        where: { id: d.questionId },
        select: { id: true, status: true, currentVersionId: true },
      });
      const source = await tx.examSource.findUnique({
        where: { id: d.examSourceId },
        select: { id: true, status: true, subjectId: true },
      });
      if (!q || !source) return lfail('not_found');
      assertSubjectScope(actor, source.subjectId); // editors add to sources in their own subjects
      if (source.status === 'ARCHIVED') return lfail('source_archived');
      if (q.status === 'ARCHIVED') return lfail('question_archived');
      const printedVersionId = d.printedVersionId ?? q.currentVersionId;
      if (!printedVersionId) return lfail('version_mismatch');
      const id = uuidv7();
      await tx.questionAppearance.create({
        data: {
          id,
          questionId: d.questionId,
          printedVersionId,
          examSourceId: d.examSourceId,
          questionNumberLabel: d.questionNumberLabel,
          sortKey: d.sortKey,
          marks: d.marks == null ? null : d.marks.toFixed(2),
          citation: d.citation ?? null,
          verificationStatus: d.verificationStatus ?? 'UNVERIFIED',
          createdById: actor.user.id,
          importBatchId: d.importBatchId ?? null,
        },
      });
      await refreshQuestionSearch(d.questionId, tx);
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'question.appearance.add',
        entityType: 'Question',
        entityId: d.questionId,
        after: { appearanceId: id, examSourceId: d.examSourceId, label: d.questionNumberLabel },
      });
      return { ok: true as const, appearanceId: id };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

export async function updateAppearance(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(updateSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const { appearanceId, ...d } = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      const a = await tx.questionAppearance.findUnique({
        where: { id: appearanceId },
        select: {
          questionId: true,
          examSourceId: true,
          examSource: { select: { subjectId: true } },
        },
      });
      if (!a) return lfail('appearance_not_found');
      await lockQuestion(tx, a.questionId);
      await assertQuestionScope(tx, actor, a.questionId, 'question.edit');
      assertSubjectScope(actor, a.examSource.subjectId);
      const data = {
        ...(d.questionNumberLabel !== undefined
          ? { questionNumberLabel: d.questionNumberLabel }
          : {}),
        ...(d.sortKey !== undefined ? { sortKey: d.sortKey } : {}),
        ...(d.marks !== undefined ? { marks: d.marks === null ? null : d.marks.toFixed(2) } : {}),
        ...(d.citation !== undefined ? { citation: d.citation } : {}),
        ...(d.verificationStatus !== undefined ? { verificationStatus: d.verificationStatus } : {}),
      };
      await tx.questionAppearance.update({ where: { id: appearanceId }, data });
      await refreshQuestionSearch(a.questionId, tx);
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'question.appearance.update',
        entityType: 'Question',
        entityId: a.questionId,
        after: { appearanceId, ...data },
      });
      return { ok: true as const };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

export async function removeAppearance(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(removeSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  return prisma.$transaction(async (tx) => {
    const a = await tx.questionAppearance.findUnique({
      where: { id: p.data.appearanceId },
      select: { questionId: true, examSourceId: true, examSource: { select: { subjectId: true } } },
    });
    if (!a) return lfail('appearance_not_found');
    await lockQuestion(tx, a.questionId);
    await assertQuestionScope(tx, actor, a.questionId, 'question.edit');
    assertSubjectScope(actor, a.examSource.subjectId);
    await tx.questionAppearance.delete({ where: { id: p.data.appearanceId } });
    await refreshQuestionSearch(a.questionId, tx);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'question.appearance.remove',
      entityType: 'Question',
      entityId: a.questionId,
      before: { appearanceId: p.data.appearanceId, examSourceId: a.examSourceId },
    });
    return { ok: true as const };
  }, TX_OPTIONS);
}

/** Re-number a source's appearances 1..n in the given order. Swaps are legal: the sort-key constraint is deferred. */
export async function reorderAppearances(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(reorderSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  if (new Set(d.appearanceIds).size !== d.appearanceIds.length)
    return lfail('invalid', [
      { path: 'appearanceIds', code: 'DUPLICATE', message: 'duplicate id' },
    ]);
  return prisma.$transaction(async (tx) => {
    await lockExamSource(tx, d.examSourceId);
    const source = await tx.examSource.findUnique({
      where: { id: d.examSourceId },
      select: { subjectId: true },
    });
    if (!source) return lfail('not_found');
    assertSubjectScope(actor, source.subjectId);
    const rows = await tx.questionAppearance.findMany({
      where: { examSourceId: d.examSourceId },
      select: { id: true, questionId: true, sortKey: true },
    });
    if (
      rows.length !== d.appearanceIds.length ||
      !rows.every((r) => d.appearanceIds.includes(r.id))
    )
      return lfail('invalid', [
        {
          path: 'appearanceIds',
          code: 'MISMATCH',
          message: 'must list every appearance of the source exactly once',
        },
      ]);
    for (const r of rows) await assertQuestionScope(tx, actor, r.questionId, 'question.edit');
    await tx.$executeRaw`SET CONSTRAINTS "QuestionAppearance_examSourceId_sortKey_key" DEFERRED`;
    for (const [i, id] of d.appearanceIds.entries())
      await tx.questionAppearance.update({ where: { id }, data: { sortKey: i + 1 } });
    for (const r of rows) await refreshQuestionSearch(r.questionId, tx);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'examsource.reorder',
      entityType: 'ExamSource',
      entityId: d.examSourceId,
      after: { count: rows.length },
    });
    return { ok: true as const };
  }, TX_OPTIONS);
}
