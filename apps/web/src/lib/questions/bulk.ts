import {
  uuidv7,
  writeAudit,
  type PrismaClient,
  type QuestionStatus,
  type RightsStatus,
  type SourceType,
} from '@hsc/db';
import { z } from 'zod';
import type { Tx } from '@/lib/academic/nodes';
import { authorize } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { txAsPrisma } from '@/lib/imports/shim';
import { publishBlockedBy, readPublishGate } from '@/lib/settings/publish-gate';
import { addMapping, replaceMappings } from './mappings';
import { parseInput, uuid, lfail } from './links-common';
import { refreshQuestionSearch } from './search';
import { assertQuestionScope, assertSubjectScope, subjectIdOfChapter } from './scope';
import {
  assertCan,
  auditBase,
  isPublishable,
  transitionInTx,
  TX_OPTIONS,
  type QuestionActor,
} from './service';

// Bulk actions and their 24-hour undo (PRD J.5, D.9 BulkAction). One transaction per action: the targets are locked in
// id order, the whole batch is refused when ANY target is outside the editor's subjects (never half a batch), and the
// questions that simply cannot take the action (not publishable, already mapped...) are skipped and reported. Every
// write refreshes the search row and writes its audit row in the same transaction. Undo never deletes versions.

export const BULK_MAX = 100;
export const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

const code = z.string().regex(/^Q[0-9A-HJKMNP-TV-Z]{6}$/);
const codes = z.array(code).min(1).max(BULK_MAX);
const RIGHTS = z.enum([
  'UNKNOWN',
  'ORIGINAL',
  'OFFICIAL_EXAM_PAPER',
  'LICENSED',
  'TEACHER_OWNED',
  'THIRD_PARTY_UNLICENSED',
]);
const SOURCE = z.enum([
  'BOARD_PAPER',
  'UNIVERSITY_PAPER',
  'TEXTBOOK',
  'GUIDE_BOOK',
  'TEST_PAPER',
  'TEAM_ORIGINAL',
  'OTHER',
]);

const bulkSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('PUBLISH'), publicCodes: codes }),
  z.strictObject({ kind: z.literal('UNPUBLISH'), publicCodes: codes }),
  z.strictObject({ kind: z.literal('ARCHIVE'), publicCodes: codes }),
  z.strictObject({
    kind: z.literal('MAP_CHAPTER'),
    publicCodes: codes,
    chapterId: uuid,
    topicId: uuid.nullable().optional(),
    mode: z.enum(['add', 'replace']),
  }),
  z
    .strictObject({
      kind: z.literal('SET_RIGHTS'),
      publicCodes: codes,
      rightsStatus: RIGHTS.optional(),
      sourceType: SOURCE.nullable().optional(),
      sourceNote: z.string().trim().max(500).nullable().optional(),
    })
    .refine(
      (v) =>
        v.rightsStatus !== undefined || v.sourceType !== undefined || v.sourceNote !== undefined,
      {
        message: 'nothing to change',
      },
    ),
]);
export type BulkInput = z.input<typeof bulkSchema>;

export type BulkSkipReason =
  | 'not_found'
  | 'invalid_transition'
  | 'not_publishable'
  // P2-S9b (PRD J.11): a verification switch is ON and this question fails it. Skipped, never a failed batch.
  | 'verification_required'
  | 'mapping_exists'
  | 'unchanged'
  | 'changed_since'
  | 'forbidden';
export interface BulkSkip {
  publicCode: string;
  reason: BulkSkipReason;
}

interface MappingSnap {
  chapterId: string;
  topicId: string | null;
  isPrimary: boolean;
  source: 'IMPORT' | 'EDITOR' | 'AI_SUGGESTED_ACCEPTED';
}
interface RightsSnap {
  rightsStatus: RightsStatus;
  sourceType: SourceType | null;
  sourceNote: string | null;
}
/** One target's before/after state: what undo checks ("still as the action left it?") and restores. */
type InverseItem =
  | {
      questionId: string;
      publicCode: string;
      before: { status: QuestionStatus; publishedAt: string | null };
      after: { status: QuestionStatus };
    }
  | {
      questionId: string;
      publicCode: string;
      before: { mappings: MappingSnap[] };
      after: { mappings: MappingSnap[] };
    }
  | { questionId: string; publicCode: string; before: RightsSnap; after: RightsSnap };

type Fail = {
  ok: false;
  error: 'invalid' | 'expired' | 'already_undone' | 'not_found' | 'chapter_unusable';
};
const fail = (error: Fail['error']): Fail => ({ ok: false, error });

const sortedIds = (ids: string[]) => [...ids].sort();

async function lockQuestions(tx: Tx, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT id FROM "Question" WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
}

async function mappingSnapshot(tx: Tx, questionId: string): Promise<MappingSnap[]> {
  const rows = await tx.questionAcademicMapping.findMany({
    where: { questionId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { chapterId: true, topicId: true, isPrimary: true, source: true },
  });
  return rows;
}
const sameRights = (a: RightsSnap, b: RightsSnap) =>
  a.rightsStatus === b.rightsStatus &&
  a.sourceType === b.sourceType &&
  a.sourceNote === b.sourceNote;
const mapKey = (m: MappingSnap) => `${m.chapterId}:${m.topicId ?? ''}:${m.isPrimary ? 1 : 0}`;
const sameMappings = (a: MappingSnap[], b: MappingSnap[]) =>
  JSON.stringify(a.map(mapKey).sort()) === JSON.stringify(b.map(mapKey).sort());

/** Replace a question's mappings with an exact snapshot (undo keeps the original `source` of every row). */
async function restoreMappings(tx: Tx, questionId: string, snap: MappingSnap[]): Promise<void> {
  await tx.questionAcademicMapping.deleteMany({ where: { questionId } });
  for (const m of [...snap].sort((x, y) => Number(y.isPrimary) - Number(x.isPrimary)))
    await tx.questionAcademicMapping.create({
      data: {
        id: uuidv7(),
        questionId,
        chapterId: m.chapterId,
        topicId: m.topicId,
        isPrimary: m.isPrimary,
        source: m.source,
      },
    });
}

const base = (actor: QuestionActor) => auditBase(actor);

/** Run one bulk action over up to 100 questions. Returns what changed, what was skipped and the BulkAction id. */
export async function runBulkAction(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown,
): Promise<
  | {
      ok: true;
      bulkActionId: string | null;
      changed: number;
      skipped: BulkSkip[];
      publicChanged: boolean;
    }
  | Fail
  | { ok: false; error: 'invalid'; issues: ReturnType<typeof lfail>['issues'] }
> {
  const parsed = parseInput(bulkSchema, raw);
  if (!parsed.ok) return { ok: false, error: 'invalid', issues: parsed.issues };
  const d = parsed.data;
  assertCan(
    actor,
    d.kind === 'MAP_CHAPTER' || d.kind === 'SET_RIGHTS' ? 'question.edit' : 'question.publish',
  );
  const wanted = [...new Set(d.publicCodes)];

  return prisma.$transaction(async (tx) => {
    const rows = await tx.question.findMany({
      where: { publicCode: { in: wanted }, ownerTeacherId: null },
      select: {
        id: true,
        publicCode: true,
        status: true,
        publishedAt: true,
        currentVersionId: true,
      },
      orderBy: { id: 'asc' },
    });
    const skipped: BulkSkip[] = wanted
      .filter((c) => !rows.some((r) => r.publicCode === c))
      .map((publicCode) => ({ publicCode, reason: 'not_found' as const }));
    await lockQuestions(
      tx,
      rows.map((r) => r.id),
    );

    // Whole-batch scope check: one target outside the editor's subjects refuses everything (FORBIDDEN rolls back).
    const scopeAction =
      d.kind === 'MAP_CHAPTER' || d.kind === 'SET_RIGHTS' ? 'question.edit' : 'question.publish';
    for (const r of rows) await assertQuestionScope(tx, actor, r.id, scopeAction);

    if (d.kind === 'MAP_CHAPTER') {
      const chapter = await tx.chapter.findUnique({
        where: { id: d.chapterId },
        select: { status: true },
      });
      if (!chapter || chapter.status === 'ARCHIVED') return fail('chapter_unusable');
      if (d.topicId) {
        const topic = await tx.topic.findUnique({
          where: { id: d.topicId },
          select: { chapterId: true, status: true },
        });
        if (!topic || topic.chapterId !== d.chapterId || topic.status === 'ARCHIVED')
          return fail('chapter_unusable');
      }
      const subjectId = await subjectIdOfChapter(tx, d.chapterId);
      if (subjectId) assertSubjectScope(actor, subjectId); // a scoped editor maps only into own subjects
    }

    const inverse: InverseItem[] = [];
    const inner = txAsPrisma(tx);
    const publishGate = d.kind === 'PUBLISH' ? await readPublishGate(tx) : null;
    for (const r of rows) {
      switch (d.kind) {
        case 'PUBLISH': {
          if (r.status !== 'DRAFT' || !r.currentVersionId) {
            skipped.push({ publicCode: r.publicCode, reason: 'invalid_transition' });
            break;
          }
          if (!(await isPublishable(tx, r.currentVersionId))) {
            skipped.push({ publicCode: r.publicCode, reason: 'not_publishable' });
            break;
          }
          if (
            publishGate &&
            (await publishBlockedBy(tx, publishGate, r.id, r.currentVersionId)) !== null
          ) {
            skipped.push({ publicCode: r.publicCode, reason: 'verification_required' });
            break;
          }
          await tx.question.update({
            where: { id: r.id },
            data: { status: 'PUBLISHED', publishedAt: r.publishedAt ?? new Date() },
          });
          await refreshQuestionSearch(r.id, tx);
          await writeAudit(tx, {
            ...base(actor),
            action: 'question.publish',
            entityType: 'Question',
            entityId: r.id,
            before: { status: 'DRAFT' },
            after: { status: 'PUBLISHED', via: 'bulk' },
          });
          inverse.push({
            questionId: r.id,
            publicCode: r.publicCode,
            before: { status: 'DRAFT', publishedAt: r.publishedAt?.toISOString() ?? null },
            after: { status: 'PUBLISHED' },
          });
          break;
        }
        case 'UNPUBLISH':
        case 'ARCHIVE': {
          const t = await transitionInTx(tx, actor, {
            questionId: r.id,
            action: d.kind === 'UNPUBLISH' ? 'unpublish' : 'archive',
          });
          if (!t.ok) {
            skipped.push({
              publicCode: r.publicCode,
              reason: t.error === 'not_found' ? 'not_found' : 'invalid_transition',
            });
            break;
          }
          inverse.push({
            questionId: r.id,
            publicCode: r.publicCode,
            before: { status: t.previous, publishedAt: r.publishedAt?.toISOString() ?? null },
            after: { status: t.status },
          });
          break;
        }
        case 'MAP_CHAPTER': {
          const before = await mappingSnapshot(tx, r.id);
          const res =
            d.mode === 'add'
              ? await addMapping(inner, actor, {
                  questionId: r.id,
                  chapterId: d.chapterId,
                  topicId: d.topicId ?? null,
                  source: 'EDITOR',
                })
              : await replaceMappings(inner, actor, {
                  questionId: r.id,
                  mappings: [
                    { chapterId: d.chapterId, topicId: d.topicId ?? null, isPrimary: true },
                  ],
                  source: 'EDITOR',
                });
          if (!res.ok) {
            skipped.push({
              publicCode: r.publicCode,
              reason: res.error === 'mapping_exists' ? 'mapping_exists' : 'invalid_transition',
            });
            break;
          }
          const after = await mappingSnapshot(tx, r.id);
          if (sameMappings(before, after)) {
            skipped.push({ publicCode: r.publicCode, reason: 'unchanged' });
            break;
          }
          inverse.push({
            questionId: r.id,
            publicCode: r.publicCode,
            before: { mappings: before },
            after: { mappings: after },
          });
          break;
        }
        case 'SET_RIGHTS': {
          const q = await tx.question.findUniqueOrThrow({
            where: { id: r.id },
            select: { rightsStatus: true, sourceType: true, sourceNote: true },
          });
          const next: RightsSnap = {
            rightsStatus: d.rightsStatus ?? q.rightsStatus,
            sourceType: d.sourceType === undefined ? q.sourceType : d.sourceType,
            sourceNote: d.sourceNote === undefined ? q.sourceNote : d.sourceNote || null,
          };
          const prev: RightsSnap = {
            rightsStatus: q.rightsStatus,
            sourceType: q.sourceType,
            sourceNote: q.sourceNote,
          };
          if (sameRights(next, prev)) {
            skipped.push({ publicCode: r.publicCode, reason: 'unchanged' });
            break;
          }
          await tx.question.update({
            where: { id: r.id },
            data: {
              rightsStatus: next.rightsStatus,
              sourceType: next.sourceType,
              sourceNote: next.sourceNote,
            },
          });
          await refreshQuestionSearch(r.id, tx);
          await writeAudit(tx, {
            ...base(actor),
            action: 'question.meta.update',
            entityType: 'Question',
            entityId: r.id,
            before: prev as unknown as Record<string, unknown>,
            after: { ...next, via: 'bulk' },
          });
          inverse.push({ questionId: r.id, publicCode: r.publicCode, before: prev, after: next });
          break;
        }
      }
    }

    const { publicCodes: _codes, kind, ...params } = d;
    void _codes;
    let bulkActionId: string | null = null;
    if (inverse.length > 0) {
      bulkActionId = uuidv7();
      await tx.bulkAction.create({
        data: {
          id: bulkActionId,
          actorId: actor.user.id,
          kind,
          targetIds: inverse.map((i) => i.questionId),
          params: params as object,
          inverse: inverse as unknown as object,
          skipped: skipped as unknown as object,
        },
      });
      await writeAudit(tx, {
        ...base(actor),
        action: 'bulk.run',
        entityType: 'BulkAction',
        entityId: bulkActionId,
        after: { kind, changed: inverse.length, skipped: skipped.length },
      });
    }
    return {
      ok: true as const,
      bulkActionId,
      changed: inverse.length,
      skipped,
      // Status and mapping changes move public pages; rights and source do not.
      publicChanged: inverse.length > 0 && kind !== 'SET_RIGHTS',
    };
  }, TX_OPTIONS);
}

const undoSchema = z.strictObject({ bulkActionId: uuid });

/**
 * Undo within 24 hours (PRD J.5). Locks the action row and every target, then restores each target only if it is
 * still exactly as the action left it; anything edited since is skipped and reported, never overwritten.
 */
export async function undoBulkAction(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown,
  now: Date = new Date(),
): Promise<
  | { ok: true; restored: number; skipped: BulkSkip[]; publicChanged: boolean }
  | Fail
  | { ok: false; error: 'invalid'; issues: ReturnType<typeof lfail>['issues'] }
> {
  assertCan(actor, 'question.edit');
  const parsed = parseInput(undoSchema, raw);
  if (!parsed.ok) return { ok: false, error: 'invalid', issues: parsed.issues };
  const { bulkActionId } = parsed.data;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "BulkAction" WHERE id = ${bulkActionId}::uuid FOR UPDATE`;
    const a = await tx.bulkAction.findUnique({ where: { id: bulkActionId } });
    if (!a) return fail('not_found');
    // Members undo their own actions; the Content Admin tier undoes anyone's.
    if (a.actorId !== actor.user.id && !authorize(actor.user, 'question.manage').ok)
      throw new DomainError('FORBIDDEN');
    if (a.undoneAt) return fail('already_undone');
    if (now.getTime() - a.createdAt.getTime() > UNDO_WINDOW_MS) return fail('expired');

    const items = a.inverse as unknown as InverseItem[];
    await lockQuestions(tx, sortedIds(items.map((i) => i.questionId)));
    const scopeAction =
      a.kind === 'MAP_CHAPTER' || a.kind === 'SET_RIGHTS' ? 'question.edit' : 'question.publish';
    const skipped: BulkSkip[] = [];
    let restored = 0;
    for (const item of [...items].sort((x, y) => (x.questionId < y.questionId ? -1 : 1))) {
      const q = await tx.question.findUnique({
        where: { id: item.questionId },
        select: { id: true, status: true, rightsStatus: true, sourceType: true, sourceNote: true },
      });
      if (!q) {
        skipped.push({ publicCode: item.publicCode, reason: 'not_found' });
        continue;
      }
      try {
        await assertQuestionScope(tx, actor, q.id, scopeAction);
      } catch (e) {
        if (e instanceof DomainError && e.code === 'FORBIDDEN') {
          skipped.push({ publicCode: item.publicCode, reason: 'forbidden' });
          continue;
        }
        throw e;
      }
      if (a.kind === 'MAP_CHAPTER') {
        const it = item as Extract<InverseItem, { before: { mappings: MappingSnap[] } }>;
        if (!sameMappings(await mappingSnapshot(tx, q.id), it.after.mappings)) {
          skipped.push({ publicCode: item.publicCode, reason: 'changed_since' });
          continue;
        }
        await restoreMappings(tx, q.id, it.before.mappings);
      } else if (a.kind === 'SET_RIGHTS') {
        const it = item as Extract<InverseItem, { before: RightsSnap }>;
        const now_: RightsSnap = {
          rightsStatus: q.rightsStatus,
          sourceType: q.sourceType,
          sourceNote: q.sourceNote,
        };
        if (!sameRights(now_, it.after)) {
          skipped.push({ publicCode: item.publicCode, reason: 'changed_since' });
          continue;
        }
        await tx.question.update({
          where: { id: q.id },
          data: {
            rightsStatus: it.before.rightsStatus,
            sourceType: it.before.sourceType,
            sourceNote: it.before.sourceNote,
          },
        });
      } else {
        const it = item as Extract<InverseItem, { before: { status: string } }>;
        if (q.status !== it.after.status) {
          skipped.push({ publicCode: item.publicCode, reason: 'changed_since' });
          continue;
        }
        // The EXACT prior status: `restore` would republish a question hidden for copyright (PRD C.8).
        await tx.question.update({
          where: { id: q.id },
          data: {
            status: it.before.status,
            ...(a.kind === 'PUBLISH'
              ? { publishedAt: it.before.publishedAt ? new Date(it.before.publishedAt) : null }
              : {}),
          },
        });
      }
      await refreshQuestionSearch(q.id, tx);
      await writeAudit(tx, {
        ...base(actor),
        action: 'question.bulk.undo',
        entityType: 'Question',
        entityId: q.id,
        before: item.after as unknown as Record<string, unknown>,
        after: item.before as unknown as Record<string, unknown>,
      });
      restored += 1;
    }
    await tx.bulkAction.update({
      where: { id: a.id },
      data: { undoneAt: now, undoneById: actor.user.id },
    });
    await writeAudit(tx, {
      ...base(actor),
      action: 'bulk.undo',
      entityType: 'BulkAction',
      entityId: a.id,
      after: { kind: a.kind, restored, skipped: skipped.length },
    });
    return {
      ok: true as const,
      restored,
      skipped,
      publicChanged: restored > 0 && a.kind !== 'SET_RIGHTS',
    };
  }, TX_OPTIONS);
}

export interface BulkActionRowDTO {
  id: string;
  kind: 'PUBLISH' | 'UNPUBLISH' | 'ARCHIVE' | 'MAP_CHAPTER' | 'SET_RIGHTS';
  count: number;
  skippedCount: number;
  actorName: string;
  mine: boolean;
  createdAt: string;
  undoUntil: string;
  undone: boolean;
  /** Not undone, inside the 24-hour window and the viewer may undo it. */
  canUndo: boolean;
  /** Mapping actions: the chapter the action targeted, for the row text. */
  chapterLabel: string | null;
}

/**
 * ADM-13: bulk actions of the last 24 hours. A member sees their own; the Content Admin tier sees everyone's.
 */
export async function listRecentBulkActions(
  prisma: PrismaClient,
  actor: QuestionActor,
  opts: { now?: Date; limit?: number } = {},
): Promise<BulkActionRowDTO[]> {
  assertCan(actor, 'question.edit');
  const now = opts.now ?? new Date();
  const all = authorize(actor.user, 'question.manage').ok;
  const rows = await prisma.bulkAction.findMany({
    where: {
      createdAt: { gt: new Date(now.getTime() - UNDO_WINDOW_MS) },
      ...(all ? {} : { actorId: actor.user.id }),
    },
    orderBy: { createdAt: 'desc' },
    take: Math.min(Math.max(opts.limit ?? 50, 1), 100),
  });
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.actorId))] } },
    select: { id: true, displayName: true },
  });
  const nameOf = new Map(users.map((u) => [u.id, u.displayName]));
  const chapterIds = rows.flatMap((r) => {
    const p = r.params as { chapterId?: string } | null;
    return r.kind === 'MAP_CHAPTER' && p?.chapterId ? [p.chapterId] : [];
  });
  const chapters = chapterIds.length
    ? await prisma.chapter.findMany({
        where: { id: { in: chapterIds } },
        select: {
          id: true,
          nameBn: true,
          paper: { select: { nameBn: true, subject: { select: { nameBn: true } } } },
        },
      })
    : [];
  const chapterLabel = new Map(
    chapters.map((c) => [c.id, `${c.paper.subject.nameBn} · ${c.paper.nameBn} · ${c.nameBn}`]),
  );
  return rows.map((r) => {
    const until = new Date(r.createdAt.getTime() + UNDO_WINDOW_MS);
    const mine = r.actorId === actor.user.id;
    const p = r.params as { chapterId?: string } | null;
    return {
      id: r.id,
      kind: r.kind,
      count: r.targetIds.length,
      skippedCount: Array.isArray(r.skipped) ? r.skipped.length : 0,
      actorName: nameOf.get(r.actorId) ?? '',
      mine,
      createdAt: r.createdAt.toISOString(),
      undoUntil: until.toISOString(),
      undone: r.undoneAt !== null,
      canUndo: r.undoneAt === null && until.getTime() > now.getTime() && (mine || all),
      chapterLabel: p?.chapterId ? (chapterLabel.get(p.chapterId) ?? null) : null,
    };
  });
}
