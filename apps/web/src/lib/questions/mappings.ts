import { uuidv7, writeAudit, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import type { Tx } from '@/lib/academic/nodes';
import {
  TX_OPTIONS,
  assertCan,
  auditBase,
  lfail,
  lockQuestion,
  mapLinkDbError,
  parseInput,
  uuid,
  type LResult,
} from './links-common';
import { refreshQuestionSearch } from './search';
import { assertQuestionScope, assertSubjectScope, subjectIdOfChapter } from './scope';
import type { QuestionActor } from './service';

// Question -> chapter/topic mappings (PRD D.4.4). Classification is not content: it lives on the Question,
// is audit-logged and never creates a version. Zero mappings is valid ("Needs chapter").
// The service keeps exactly one primary mapping whenever at least one mapping exists; the database only
// guarantees at most one (partial unique index).

const SOURCE = z.enum(['IMPORT', 'EDITOR', 'AI_SUGGESTED_ACCEPTED']);
const target = z.strictObject({
  chapterId: uuid,
  topicId: uuid.nullable().optional(),
  isPrimary: z.boolean().optional(),
});
const addSchema = z.strictObject({
  questionId: uuid,
  ...target.shape,
  source: SOURCE.default('EDITOR'),
});
const removeSchema = z.strictObject({ questionId: uuid, mappingId: uuid });
const primarySchema = z.strictObject({ questionId: uuid, mappingId: uuid });
const replaceSchema = z.strictObject({
  questionId: uuid,
  mappings: z.array(target).max(20),
  source: SOURCE.default('EDITOR'),
});

interface MappingRow {
  id: string;
  chapterId: string;
  topicId: string | null;
  isPrimary: boolean;
}

const snapshot = (rows: MappingRow[]) =>
  rows.map((r) => ({
    chapterId: r.chapterId,
    topicId: r.topicId,
    isPrimary: r.isPrimary,
  }));

async function currentMappings(tx: Tx, questionId: string): Promise<MappingRow[]> {
  return tx.questionAcademicMapping.findMany({
    where: { questionId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, chapterId: true, topicId: true, isPrimary: true },
  });
}

/** Validate a target: chapter (and topic) exist, are not archived, and the topic belongs to the chapter. */
async function checkTarget(
  tx: Tx,
  actor: QuestionActor,
  t: { chapterId: string; topicId?: string | null | undefined },
): Promise<ReturnType<typeof lfail> | null> {
  const chapter = await tx.chapter.findUnique({
    where: { id: t.chapterId },
    select: { status: true },
  });
  if (!chapter)
    return lfail('not_found', [
      { path: 'chapterId', code: 'NOT_FOUND', message: 'no such chapter' },
    ]);
  if (chapter.status === 'ARCHIVED') return lfail('chapter_archived');
  if (t.topicId) {
    const topic = await tx.topic.findUnique({
      where: { id: t.topicId },
      select: { chapterId: true, status: true },
    });
    if (!topic)
      return lfail('not_found', [{ path: 'topicId', code: 'NOT_FOUND', message: 'no such topic' }]);
    if (topic.chapterId !== t.chapterId) return lfail('topic_mismatch');
    if (topic.status === 'ARCHIVED') return lfail('chapter_archived');
  }
  const subjectId = await subjectIdOfChapter(tx, t.chapterId);
  if (subjectId) assertSubjectScope(actor, subjectId); // a scoped editor maps only into own subjects
  return null;
}

/** Exactly one primary when any mapping exists: promote the oldest if the primary is gone. */
async function ensurePrimary(tx: Tx, questionId: string): Promise<void> {
  const rows = await currentMappings(tx, questionId);
  if (rows.length === 0 || rows.some((r) => r.isPrimary)) return;
  const first = rows[0];
  if (first)
    await tx.questionAcademicMapping.update({ where: { id: first.id }, data: { isPrimary: true } });
}

async function finish(
  tx: Tx,
  actor: QuestionActor,
  questionId: string,
  action: string,
  before: MappingRow[],
): Promise<void> {
  await ensurePrimary(tx, questionId);
  const after = await currentMappings(tx, questionId);
  await refreshQuestionSearch(questionId, tx);
  await writeAudit(tx, {
    ...auditBase(actor),
    action,
    entityType: 'Question',
    entityId: questionId,
    before: { mappings: snapshot(before) },
    after: { mappings: snapshot(after) },
  });
}

async function openQuestion(tx: Tx, actor: QuestionActor, questionId: string) {
  await lockQuestion(tx, questionId);
  const q = await tx.question.findUnique({ where: { id: questionId }, select: { id: true } });
  if (!q) return null;
  await assertQuestionScope(tx, actor, questionId, 'question.edit');
  return q;
}

/** Insert one mapping row (target already validated). The first mapping, or an explicit request, is primary. */
async function insertMapping(
  tx: Tx,
  questionId: string,
  t: { chapterId: string; topicId?: string | null | undefined; isPrimary?: boolean | undefined },
  source: z.infer<typeof SOURCE>,
  existing: MappingRow[],
): Promise<void> {
  const wantsPrimary = t.isPrimary === true || existing.length === 0;
  if (wantsPrimary)
    await tx.questionAcademicMapping.updateMany({
      where: { questionId, isPrimary: true },
      data: { isPrimary: false },
    });
  await tx.questionAcademicMapping.create({
    data: {
      id: uuidv7(),
      questionId,
      chapterId: t.chapterId,
      topicId: t.topicId ?? null,
      isPrimary: wantsPrimary,
      source,
    },
  });
}

export async function addMapping(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ mappingId: string }>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(addSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await openQuestion(tx, actor, d.questionId))) return lfail('not_found');
      const bad = await checkTarget(tx, actor, d);
      if (bad) return bad;
      const before = await currentMappings(tx, d.questionId);
      if (before.some((m) => m.chapterId === d.chapterId && m.topicId === (d.topicId ?? null)))
        return lfail('mapping_exists');
      await insertMapping(tx, d.questionId, d, d.source, before);
      await finish(tx, actor, d.questionId, 'question.mapping.add', before);
      const created = await tx.questionAcademicMapping.findFirstOrThrow({
        where: { questionId: d.questionId, chapterId: d.chapterId, topicId: d.topicId ?? null },
        select: { id: true },
      });
      return { ok: true as const, mappingId: created.id };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

export async function removeMapping(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(removeSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  return prisma.$transaction(async (tx) => {
    if (!(await openQuestion(tx, actor, d.questionId))) return lfail('not_found');
    const before = await currentMappings(tx, d.questionId);
    const row = before.find((m) => m.id === d.mappingId);
    if (!row) return lfail('mapping_not_found');
    const subjectId = await subjectIdOfChapter(tx, row.chapterId);
    if (subjectId) assertSubjectScope(actor, subjectId); // cannot remove another subject's classification
    await tx.questionAcademicMapping.delete({ where: { id: row.id } });
    await finish(tx, actor, d.questionId, 'question.mapping.remove', before);
    return { ok: true as const };
  }, TX_OPTIONS);
}

export async function setPrimaryMapping(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(primarySchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  return prisma.$transaction(async (tx) => {
    if (!(await openQuestion(tx, actor, d.questionId))) return lfail('not_found');
    const before = await currentMappings(tx, d.questionId);
    if (!before.some((m) => m.id === d.mappingId)) return lfail('mapping_not_found');
    await tx.questionAcademicMapping.updateMany({
      where: { questionId: d.questionId, isPrimary: true },
      data: { isPrimary: false },
    });
    await tx.questionAcademicMapping.update({
      where: { id: d.mappingId },
      data: { isPrimary: true },
    });
    await finish(tx, actor, d.questionId, 'question.mapping.primary', before);
    return { ok: true as const };
  }, TX_OPTIONS);
}

/**
 * Make the question's mappings exactly `mappings` (import and "save classification" in the editor).
 * Unchanged rows are kept; only added and removed rows need subject scope. The first entry (or the one
 * flagged primary) becomes primary.
 */
export async function replaceMappings(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ added: number; removed: number }>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(replaceSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  const key = (c: string, t: string | null | undefined) => `${c}:${t ?? ''}`;
  if (new Set(d.mappings.map((m) => key(m.chapterId, m.topicId))).size !== d.mappings.length)
    return lfail('invalid', [
      { path: 'mappings', code: 'DUPLICATE', message: 'duplicate chapter/topic' },
    ]);
  if (d.mappings.filter((m) => m.isPrimary).length > 1)
    return lfail('invalid', [
      { path: 'mappings', code: 'PRIMARY', message: 'at most one primary' },
    ]);
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await openQuestion(tx, actor, d.questionId))) return lfail('not_found');
      const before = await currentMappings(tx, d.questionId);
      const wanted = new Map(d.mappings.map((m) => [key(m.chapterId, m.topicId), m]));
      const have = new Map(before.map((m) => [key(m.chapterId, m.topicId), m]));
      const toRemove = before.filter((m) => !wanted.has(key(m.chapterId, m.topicId)));
      const toAdd = d.mappings.filter((m) => !have.has(key(m.chapterId, m.topicId)));
      for (const t of toAdd) {
        const bad = await checkTarget(tx, actor, t);
        if (bad) return bad;
      }
      for (const m of toRemove) {
        const subjectId = await subjectIdOfChapter(tx, m.chapterId);
        if (subjectId) assertSubjectScope(actor, subjectId);
      }
      if (toRemove.length)
        await tx.questionAcademicMapping.deleteMany({
          where: { id: { in: toRemove.map((m) => m.id) } },
        });
      const primaryReq = d.mappings.find((m) => m.isPrimary);
      const primaryKey = primaryReq ? key(primaryReq.chapterId, primaryReq.topicId) : null;
      let remaining = await currentMappings(tx, d.questionId);
      for (const t of toAdd) {
        await insertMapping(tx, d.questionId, { ...t, isPrimary: false }, d.source, remaining);
        remaining = await currentMappings(tx, d.questionId);
      }
      if (primaryKey) {
        const row = remaining.find((m) => key(m.chapterId, m.topicId) === primaryKey);
        if (row && !row.isPrimary) {
          await tx.questionAcademicMapping.updateMany({
            where: { questionId: d.questionId, isPrimary: true },
            data: { isPrimary: false },
          });
          await tx.questionAcademicMapping.update({
            where: { id: row.id },
            data: { isPrimary: true },
          });
        }
      }
      await finish(tx, actor, d.questionId, 'question.mapping.replace', before);
      return { ok: true as const, added: toAdd.length, removed: toRemove.length };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

/** The "Needs chapter" admin list (PRD B.1 criterion 3): questions with no mapping, cursor-paginated. */
export async function listNeedsChapter(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: { cursor?: string | null; limit?: number } = {},
): Promise<{
  items: { id: string; publicCode: string; type: 'MCQ' | 'CQ'; status: string }[];
  nextCursor: string | null;
}> {
  assertCan(actor, 'question.edit');
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  const rows = await prisma.question.findMany({
    where: { mappings: { none: {} }, status: { not: 'ARCHIVED' }, ownerTeacherId: null },
    orderBy: { id: 'asc' },
    take: limit + 1,
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    select: { id: true, publicCode: true, type: true, status: true },
  });
  const page = rows.slice(0, limit);
  return {
    items: page,
    nextCursor: rows.length > limit ? (page[page.length - 1]?.id ?? null) : null,
  };
}
