import { uuidv7, writeAudit, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import {
  TX_OPTIONS,
  assertCan,
  auditBase,
  lfail,
  lockExamSource,
  mapLinkDbError,
  parseInput,
  uuid,
  type LResult,
} from './links-common';
import { refreshQuestionSearch } from './search';
import type { QuestionActor } from './service';

// Exam sources (PRD D.4.2). Content Admin / Super Admin only (C.0 "exam sources"), via `academic.manage`.
// A board paper has ONE canonical source with setCode = null; the database enforces it (board_paper_no_set)
// and the service reports BOARD_SET_NOT_ALLOWED before it gets there so the S6 import can surface the code.

const KIND = z.enum(['HSC_BOARD', 'SSC_BOARD', 'ADMISSION', 'TEST_EXAM', 'MODEL_TEST', 'OTHER']);
const SECTION = z.enum(['MCQ', 'CQ', 'COMBINED']);
const text = z.string().trim().min(1).max(200);
/** Typo guard only (founder decision, P1-S5): not a business rule, so there is no database CHECK. */
const year = z.number().int().min(1900).max(2100);

const fields = {
  sessionLabel: text.nullable().optional(),
  examDate: z.iso.date().nullable().optional(),
  syllabusVariantId: uuid.nullable().optional(),
  expectedQuestionCount: z.number().int().min(1).max(1000).nullable().optional(),
  citation: z.string().trim().min(1).max(500).nullable().optional(),
};
const createSchema = z.strictObject({
  examBodyId: uuid,
  examKind: KIND,
  examYear: year,
  subjectId: uuid,
  paperId: uuid.nullable().optional(),
  section: SECTION,
  setCode: text.nullable().optional(),
  unitCode: text.nullable().optional(),
  ...fields,
});
const updateSchema = z.strictObject({ id: uuid, ...fields });
const archiveSchema = z.strictObject({ id: uuid, status: z.enum(['ACTIVE', 'ARCHIVED']) });

export async function createExamSource(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ examSourceId: string }>> {
  assertCan(actor, 'academic.manage');
  const p = parseInput(createSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  if ((d.examKind === 'HSC_BOARD' || d.examKind === 'SSC_BOARD') && d.setCode != null)
    return lfail('board_set_not_allowed', [
      {
        path: 'setCode',
        code: 'BOARD_SET_NOT_ALLOWED',
        message: 'a board paper has one canonical source; sets are not separate',
      },
    ]);
  try {
    return await prisma.$transaction(async (tx) => {
      const subject = await tx.subject.findUnique({
        where: { id: d.subjectId },
        select: { curriculumVersionId: true, curriculumVersion: { select: { levelId: true } } },
      });
      if (!subject)
        return lfail('not_found', [
          { path: 'subjectId', code: 'NOT_FOUND', message: 'no such subject' },
        ]);
      if (!(await tx.examBody.findUnique({ where: { id: d.examBodyId }, select: { id: true } })))
        return lfail('not_found', [
          { path: 'examBodyId', code: 'NOT_FOUND', message: 'no such exam body' },
        ]);
      const id = uuidv7();
      await tx.examSource.create({
        data: {
          id,
          examBodyId: d.examBodyId,
          levelId: subject.curriculumVersion.levelId,
          curriculumVersionId: subject.curriculumVersionId,
          examKind: d.examKind,
          examYear: d.examYear,
          subjectId: d.subjectId,
          paperId: d.paperId ?? null,
          section: d.section,
          setCode: d.setCode ?? null,
          unitCode: d.unitCode ?? null,
          sessionLabel: d.sessionLabel ?? null,
          examDate: d.examDate ? new Date(`${d.examDate}T00:00:00.000Z`) : null,
          syllabusVariantId: d.syllabusVariantId ?? null,
          expectedQuestionCount: d.expectedQuestionCount ?? null,
          citation: d.citation ?? null,
        },
      });
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'examsource.create',
        entityType: 'ExamSource',
        entityId: id,
        after: {
          examBodyId: d.examBodyId,
          examKind: d.examKind,
          examYear: d.examYear,
          section: d.section,
        },
      });
      return { ok: true as const, examSourceId: id };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

/** Questions whose search row depends on this source (appearances). */
async function refreshSourceQuestions(
  tx: Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
  examSourceId: string,
): Promise<number> {
  const rows = await tx.questionAppearance.findMany({
    where: { examSourceId },
    select: { questionId: true },
  });
  for (const r of rows) await refreshQuestionSearch(r.questionId, tx);
  return rows.length;
}

/** Editable fields only; the identity columns are frozen once appearances exist (database trigger). */
export async function updateExamSource(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'academic.manage');
  const p = parseInput(updateSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const { id, ...d } = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      await lockExamSource(tx, id);
      const before = await tx.examSource.findUnique({ where: { id } });
      if (!before) return lfail('not_found');
      const data = {
        ...(d.sessionLabel !== undefined ? { sessionLabel: d.sessionLabel } : {}),
        ...(d.examDate !== undefined
          ? { examDate: d.examDate ? new Date(`${d.examDate}T00:00:00.000Z`) : null }
          : {}),
        ...(d.syllabusVariantId !== undefined ? { syllabusVariantId: d.syllabusVariantId } : {}),
        ...(d.expectedQuestionCount !== undefined
          ? { expectedQuestionCount: d.expectedQuestionCount }
          : {}),
        ...(d.citation !== undefined ? { citation: d.citation } : {}),
      };
      await tx.examSource.update({ where: { id }, data });
      if (d.syllabusVariantId !== undefined) await refreshSourceQuestions(tx, id); // syllabusVariantIds changed
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'examsource.update',
        entityType: 'ExamSource',
        entityId: id,
        before: { syllabusVariantId: before.syllabusVariantId, citation: before.citation },
        after: data as Record<string, unknown>,
      });
      return { ok: true as const };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

/**
 * Archive or restore a source. Appearance-derived search arrays count ACTIVE sources only, so every
 * question appearing in it is refreshed in the same transaction (PRD D.3.7).
 */
export async function setExamSourceStatus(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ refreshed: number }>> {
  assertCan(actor, 'academic.manage');
  const p = parseInput(archiveSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const { id, status } = p.data;
  return prisma.$transaction(async (tx) => {
    await lockExamSource(tx, id);
    const before = await tx.examSource.findUnique({ where: { id }, select: { status: true } });
    if (!before) return lfail('not_found');
    if (before.status !== status) await tx.examSource.update({ where: { id }, data: { status } });
    const refreshed = await refreshSourceQuestions(tx, id);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: status === 'ARCHIVED' ? 'examsource.archive' : 'examsource.restore',
      entityType: 'ExamSource',
      entityId: id,
      before: { status: before.status },
      after: { status, refreshed },
    });
    return { ok: true as const, refreshed };
  }, TX_OPTIONS);
}
