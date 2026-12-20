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
import { assertQuestionScope } from './scope';
import type { QuestionActor } from './service';

// Question families (PRD D.4.1). One family per question (unique constraint); the representative must be a
// member; removing or moving the representative reassigns it FIRST (release_family_member), in the same
// transaction, then touches the member row. Membership never deletes or versions a question.

const VARIANT = z.enum([
  'EXACT_REPEAT',
  'REWORDED',
  'OPTIONS_CHANGED',
  'NUMBERS_CHANGED',
  'CONCEPT_SAME',
]);
const FAMILY_KEY = /^[a-z0-9][a-z0-9-]{4,78}[a-z0-9]$/;
const title = z.string().trim().min(1).max(200).nullable().optional();

const createSchema = z.strictObject({
  familyKey: z.string().regex(FAMILY_KEY).optional(),
  titleBn: title,
  titleEn: title,
  primaryChapterId: uuid.nullable().optional(),
});
const memberSchema = z.strictObject({
  familyId: uuid,
  questionId: uuid,
  variantType: VARIANT,
});
const removeSchema = z.strictObject({ questionId: uuid });
const repSchema = z.strictObject({ familyId: uuid, questionId: uuid });
const archiveSchema = z.strictObject({ familyId: uuid });

/** Codes returned with `ok: true` so the editor can surface the E.4.1 advice without blocking the save. */
export type FamilyWarning = 'EXACT_REPEAT_PREFER_APPEARANCE';
const warningsFor = (variant: string): FamilyWarning[] =>
  variant === 'EXACT_REPEAT' ? ['EXACT_REPEAT_PREFER_APPEARANCE'] : [];

async function lockFamily(tx: Tx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "QuestionFamily" WHERE id = ${id}::uuid FOR UPDATE`;
}

export async function createFamily(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ familyId: string; familyKey: string }>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(createSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  const familyId = uuidv7();
  const familyKey = d.familyKey ?? `fam-${familyId.replace(/-/g, '').slice(-12)}`;
  try {
    return await prisma.$transaction(async (tx) => {
      if (d.primaryChapterId) {
        const c = await tx.chapter.findUnique({
          where: { id: d.primaryChapterId },
          select: { status: true },
        });
        if (!c)
          return lfail('not_found', [
            { path: 'primaryChapterId', code: 'NOT_FOUND', message: 'no such chapter' },
          ]);
        if (c.status === 'ARCHIVED') return lfail('chapter_archived');
      }
      await tx.questionFamily.create({
        data: {
          id: familyId,
          familyKey,
          titleBn: d.titleBn ?? null,
          titleEn: d.titleEn ?? null,
          primaryChapterId: d.primaryChapterId ?? null,
          createdById: actor.user.id,
        },
      });
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'family.create',
        entityType: 'QuestionFamily',
        entityId: familyId,
        after: { familyKey },
      });
      return { ok: true as const, familyId, familyKey };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

export async function addFamilyMember(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ warnings: FamilyWarning[] }>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(memberSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      await lockFamily(tx, d.familyId);
      await lockQuestion(tx, d.questionId);
      await assertQuestionScope(tx, actor, d.questionId, 'question.edit');
      const family = await tx.questionFamily.findUnique({
        where: { id: d.familyId },
        select: { status: true },
      });
      const q = await tx.question.findUnique({ where: { id: d.questionId }, select: { id: true } });
      if (!family || !q) return lfail('not_found');
      if (family.status === 'ARCHIVED') return lfail('family_archived');
      if (
        await tx.familyMember.findUnique({
          where: { questionId: d.questionId },
          select: { id: true },
        })
      )
        return lfail('already_in_family');
      await tx.familyMember.create({
        data: {
          id: uuidv7(),
          familyId: d.familyId,
          questionId: d.questionId,
          variantType: d.variantType,
          addedById: actor.user.id,
        },
      });
      // The first member becomes the representative so a family is never "headless" once it has members.
      await tx.questionFamily.updateMany({
        where: { id: d.familyId, representativeQuestionId: null },
        data: { representativeQuestionId: d.questionId },
      });
      await refreshQuestionSearch(d.questionId, tx);
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'family.member.add',
        entityType: 'QuestionFamily',
        entityId: d.familyId,
        after: { questionId: d.questionId, variantType: d.variantType },
      });
      return { ok: true as const, warnings: warningsFor(d.variantType) };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

/** Leave the current family: reassign the representative if needed, then delete only the member row. */
async function detach(tx: Tx, questionId: string): Promise<{ familyId: string } | null> {
  const m = await tx.familyMember.findUnique({
    where: { questionId },
    select: { familyId: true },
  });
  if (!m) return null;
  await lockFamily(tx, m.familyId);
  await tx.$executeRaw`SELECT release_family_member(${questionId}::uuid)`;
  await tx.familyMember.delete({ where: { questionId } });
  return m;
}

export async function removeFamilyMember(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(removeSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  return prisma.$transaction(async (tx) => {
    await lockQuestion(tx, d.questionId);
    await assertQuestionScope(tx, actor, d.questionId, 'question.edit');
    const left = await detach(tx, d.questionId);
    if (!left) return lfail('not_in_family');
    await refreshQuestionSearch(d.questionId, tx);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'family.member.remove',
      entityType: 'QuestionFamily',
      entityId: left.familyId,
      before: { questionId: d.questionId },
    });
    return { ok: true as const };
  }, TX_OPTIONS);
}

/** Explicit, audited move to another family (PRD K: "Moving a question to another family is an explicit action"). */
export async function moveFamilyMember(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<{ warnings: FamilyWarning[] }>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(memberSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      await lockQuestion(tx, d.questionId);
      await assertQuestionScope(tx, actor, d.questionId, 'question.edit');
      const target = await tx.questionFamily.findUnique({
        where: { id: d.familyId },
        select: { status: true },
      });
      if (!target) return lfail('not_found');
      if (target.status === 'ARCHIVED') return lfail('family_archived');
      const from = await detach(tx, d.questionId);
      if (!from) return lfail('not_in_family');
      await lockFamily(tx, d.familyId);
      await tx.familyMember.create({
        data: {
          id: uuidv7(),
          familyId: d.familyId,
          questionId: d.questionId,
          variantType: d.variantType,
          addedById: actor.user.id,
        },
      });
      await tx.questionFamily.updateMany({
        where: { id: d.familyId, representativeQuestionId: null },
        data: { representativeQuestionId: d.questionId },
      });
      await refreshQuestionSearch(d.questionId, tx);
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'family.member.move',
        entityType: 'QuestionFamily',
        entityId: d.familyId,
        before: { familyId: from.familyId },
        after: { familyId: d.familyId, questionId: d.questionId, variantType: d.variantType },
      });
      return { ok: true as const, warnings: warningsFor(d.variantType) };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

export async function setRepresentative(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(repSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  return prisma.$transaction(async (tx) => {
    await lockFamily(tx, d.familyId);
    const f = await tx.questionFamily.findUnique({
      where: { id: d.familyId },
      select: { representativeQuestionId: true },
    });
    if (!f) return lfail('not_found');
    const m = await tx.familyMember.findFirst({
      where: { familyId: d.familyId, questionId: d.questionId },
    });
    if (!m) return lfail('not_in_family');
    await assertQuestionScope(tx, actor, d.questionId, 'question.edit');
    await tx.questionFamily.update({
      where: { id: d.familyId },
      data: { representativeQuestionId: d.questionId },
    });
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'family.representative.set',
      entityType: 'QuestionFamily',
      entityId: d.familyId,
      before: { representativeQuestionId: f.representativeQuestionId },
      after: { representativeQuestionId: d.questionId },
    });
    return { ok: true as const };
  }, TX_OPTIONS);
}

export async function archiveFamily(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: unknown,
): Promise<LResult<Record<never, never>>> {
  assertCan(actor, 'question.edit');
  const p = parseInput(archiveSchema, input);
  if (!p.ok) return lfail('invalid', p.issues);
  return prisma.$transaction(async (tx) => {
    await lockFamily(tx, p.data.familyId);
    const f = await tx.questionFamily.findUnique({
      where: { id: p.data.familyId },
      select: { status: true },
    });
    if (!f) return lfail('not_found');
    const members = await tx.familyMember.findMany({
      where: { familyId: p.data.familyId },
      select: { questionId: true },
    });
    for (const m of members) await assertQuestionScope(tx, actor, m.questionId, 'question.edit');
    await tx.questionFamily.update({
      where: { id: p.data.familyId },
      data: { status: 'ARCHIVED' },
    });
    for (const m of members) await refreshQuestionSearch(m.questionId, tx);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'family.archive',
      entityType: 'QuestionFamily',
      entityId: p.data.familyId,
      before: { status: f.status },
      after: { status: 'ARCHIVED' },
    });
    return { ok: true as const };
  }, TX_OPTIONS);
}
