import { Prisma, uuidv7, writeAudit, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import type { Tx } from '@/lib/academic/nodes';
import { authorize } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { diffWords, type Seg } from '@/lib/diff/words';
import { txAsPrisma } from '@/lib/imports/shim';
import { addFamilyMember, createFamily } from './families';
import { parseInput, uuid, lfail } from './links-common';
import { refreshQuestionSearch } from './search';
import { mappedSubjectIds, assertQuestionScope } from './scope';
import { assertCan, auditBase, TX_OPTIONS, type QuestionActor } from './service';

// Duplicate review queue (PRD J.7, J.5 merge tool, E.7). Pairs come from import warnings (filed at commit) and a weekly
// scan; nothing joins a family or merges automatically. "Different" is permanent: the pair row stays DISMISSED and the
// ON CONFLICT insert below never revives it.

export const NEAR_DUPLICATE_MIN = 0.85;

/** File a pair (ordered, once). Existing rows, including DISMISSED ones, are left exactly as they are. */
export async function recordDuplicatePair(
  tx: Tx,
  questionA: string,
  questionB: string,
  similarity: number,
  source: 'IMPORT' | 'SCAN',
): Promise<boolean> {
  if (questionA === questionB) return false;
  const [a, b] = questionA < questionB ? [questionA, questionB] : [questionB, questionA];
  const r = await tx.duplicatePair.createMany({
    data: [
      {
        id: uuidv7(),
        questionAId: a,
        questionBId: b,
        similarity: Math.min(Math.max(similarity, 0), 1).toFixed(3),
        source,
      },
    ],
    skipDuplicates: true,
  });
  return r.count > 0;
}

/**
 * The J.7 weekly scan: for questions created in the last `sinceDays` days, find published-or-draft neighbours in the
 * same subject (or both still unmapped) whose normalized text is >= 0.85 similar and file them. Bounded work: at most `limit` new questions,
 * three neighbours each, served by the trigram index. Run by the worker; safe to run twice.
 */
export async function scanNearDuplicates(
  prisma: PrismaClient,
  opts: { sinceDays?: number; limit?: number } = {},
): Promise<{ scanned: number; filed: number }> {
  const days = opts.sinceDays ?? 7;
  const limit = Math.min(Math.max(opts.limit ?? 2000, 1), 5000);
  const rows = await prisma.$queryRaw<Array<{ a: string; b: string; sim: number }>>`
    SELECT n.a AS a, n.b AS b, n.sim AS sim
    FROM (
      SELECT s."questionId" AS qid, s."searchText" AS txt, s."subjectIds" AS subjects
      FROM "QuestionSearch" s
      JOIN "Question" q ON q.id = s."questionId"
      WHERE q."createdAt" >= now() - (${days}::int * interval '1 day')
        AND q.status <> 'ARCHIVED' AND q."ownerTeacherId" IS NULL
        AND length(s."searchText") >= 20
      ORDER BY q."createdAt" DESC
      LIMIT ${limit}
    ) src
    CROSS JOIN LATERAL (
      SELECT src.qid AS a, o."questionId" AS b, similarity(o."searchText", src.txt) AS sim
      FROM "QuestionSearch" o
      JOIN "Question" oq ON oq.id = o."questionId"
      WHERE o."questionId" <> src.qid
        AND (o."subjectIds" && src.subjects
             OR (cardinality(o."subjectIds") = 0 AND cardinality(src.subjects) = 0))
        AND o."searchText" % src.txt
        AND oq.status <> 'ARCHIVED' AND oq."ownerTeacherId" IS NULL
      ORDER BY sim DESC
      LIMIT 3
    ) n
    WHERE n.sim >= ${NEAR_DUPLICATE_MIN}`;
  let filed = 0;
  for (const r of rows)
    if (
      await prisma.$transaction(
        (tx) => recordDuplicatePair(tx, r.a, r.b, Number(r.sim), 'SCAN'),
        TX_OPTIONS,
      )
    )
      filed += 1;
  return { scanned: rows.length, filed };
}

// ───────── read side (ADM-12) ─────────

export interface PairSideDTO {
  side: 'A' | 'B';
  publicCode: string;
  type: 'MCQ' | 'CQ';
  status: string;
  language: 'BN' | 'EN';
  examOnly: boolean;
  versionNo: number;
  /** Rendered diff of every comparable field: stem, then each option / sub-question prompt. */
  fields: Array<{ label: string; segs: Seg[] }>;
  chapters: string[];
  appearances: string[];
  familyKey: string | null;
  /** Past attempts and exam papers that use this question: any of them blocks a merge into the OTHER side. */
  examRefs: number;
  inStimulus: boolean;
}
export interface DuplicatePairDTO {
  id: string;
  similarity: number;
  source: 'IMPORT' | 'SCAN';
  a: PairSideDTO;
  b: PairSideDTO;
  /** Merge is possible both ways unless a side is blocked; the UI explains the reason. */
  mergeBlocked: 'none' | 'type_mismatch' | 'stimulus_member' | 'exam_references_both';
}

const SIDE_SELECT = {
  id: true,
  publicCode: true,
  type: true,
  status: true,
  examOnly: true,
  stimulusGroupId: true,
  currentVersion: {
    select: {
      versionNo: true,
      language: true,
      stemSource: true,
      options: { orderBy: { position: 'asc' }, select: { bodySource: true } },
      subQuestions: { orderBy: { position: 'asc' }, select: { label: true, promptSource: true } },
    },
  },
  mappings: {
    orderBy: { isPrimary: 'desc' },
    take: 3,
    select: { chapter: { select: { nameBn: true, paper: { select: { nameBn: true } } } } },
  },
  appearances: {
    take: 4,
    orderBy: { examSource: { examYear: 'desc' } },
    select: {
      questionNumberLabel: true,
      examSource: { select: { examYear: true, examBody: { select: { nameBn: true } } } },
    },
  },
  familyMember: { select: { family: { select: { familyKey: true } } } },
  _count: { select: { examQuestions: true, attemptItems: true } },
} as const satisfies Prisma.QuestionSelect;

type SideRow = {
  id: string;
  publicCode: string;
  type: 'MCQ' | 'CQ';
  status: string;
  examOnly: boolean;
  stimulusGroupId: string | null;
  currentVersion: {
    versionNo: number;
    language: 'BN' | 'EN';
    stemSource: string;
    options: Array<{ bodySource: string }>;
    subQuestions: Array<{ label: string; promptSource: string }>;
  } | null;
  mappings: Array<{ chapter: { nameBn: string; paper: { nameBn: string } } }>;
  appearances: Array<{
    questionNumberLabel: string;
    examSource: { examYear: number; examBody: { nameBn: string } };
  }>;
  familyMember: { family: { familyKey: string } } | null;
  _count: { examQuestions: number; attemptItems: number };
};

/** Comparable text blocks of a side, in a fixed order so block `i` of A lines up with block `i` of B. */
function blocks(r: SideRow): Array<{ label: string; text: string }> {
  const v = r.currentVersion;
  if (!v) return [];
  return [
    { label: 'stem', text: v.stemSource },
    ...(r.type === 'MCQ'
      ? v.options.map((o, i) => ({ label: `option:${i + 1}`, text: o.bodySource }))
      : v.subQuestions.map((s) => ({ label: `sub:${s.label}`, text: s.promptSource }))),
  ];
}

function side(row: SideRow, which: 'A' | 'B', other: SideRow): PairSideDTO {
  const mine = blocks(row);
  const theirs = blocks(other);
  const labels = [...new Set([...mine, ...theirs].map((b) => b.label))];
  const fields = labels.map((label) => {
    const x = mine.find((b) => b.label === label)?.text ?? '';
    const y = theirs.find((b) => b.label === label)?.text ?? '';
    const d = which === 'A' ? diffWords(x, y).a : diffWords(y, x).b;
    return { label, segs: d };
  });
  return {
    side: which,
    publicCode: row.publicCode,
    type: row.type,
    status: row.status,
    language: row.currentVersion?.language ?? 'BN',
    examOnly: row.examOnly,
    versionNo: row.currentVersion?.versionNo ?? 1,
    fields,
    chapters: row.mappings.map((m) => `${m.chapter.paper.nameBn} · ${m.chapter.nameBn}`),
    appearances: row.appearances.map(
      (a) => `${a.examSource.examBody.nameBn} ${a.examSource.examYear} · ${a.questionNumberLabel}`,
    ),
    familyKey: row.familyMember?.family.familyKey ?? null,
    examRefs: row._count.examQuestions + row._count.attemptItems,
    inStimulus: row.stimulusGroupId !== null,
  };
}

async function inScope(
  tx: Tx | PrismaClient,
  actor: QuestionActor,
  questionId: string,
): Promise<boolean> {
  const subjects = await mappedSubjectIds(tx as Tx, questionId);
  return subjects.length === 0
    ? authorize(actor.user, 'question.edit').ok
    : subjects.some((subjectId) => authorize(actor.user, 'question.edit', { subjectId }).ok);
}

/**
 * Open pairs, oldest first (cursor on the pair id). A pair is shown only when BOTH questions are in the viewer's
 * subjects, live (not archived) and not teacher-private, so an editor never reads a question they could not open.
 */
export async function listDuplicatePairs(
  prisma: PrismaClient,
  actor: QuestionActor,
  opts: { cursor?: string; limit?: number } = {},
): Promise<{ items: DuplicatePairDTO[]; nextCursor: string | null; openCount: number }> {
  assertCan(actor, 'question.edit');
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const where = {
    status: 'OPEN' as const,
    questionA: { status: { not: 'ARCHIVED' as const }, ownerTeacherId: null },
    questionB: { status: { not: 'ARCHIVED' as const }, ownerTeacherId: null },
  };
  const items: DuplicatePairDTO[] = [];
  let cursor = opts.cursor;
  let nextCursor: string | null = null;
  // An editor with assignments can have out-of-scope pairs in the page: keep reading (bounded) until the page is full.
  for (let pass = 0; pass < 5 && items.length < limit; pass++) {
    const rows = await prisma.duplicatePair.findMany({
      where: { ...where, ...(cursor ? { id: { gt: cursor } } : {}) },
      orderBy: { id: 'asc' },
      take: limit + 1,
      select: {
        id: true,
        similarity: true,
        source: true,
        questionA: { select: SIDE_SELECT },
        questionB: { select: SIDE_SELECT },
      },
    });
    const page = rows.slice(0, limit);
    for (const r of page) {
      if (items.length >= limit) break;
      if (
        !(await inScope(prisma, actor, r.questionA.id)) ||
        !(await inScope(prisma, actor, r.questionB.id))
      )
        continue;
      const a = r.questionA as unknown as SideRow;
      const b = r.questionB as unknown as SideRow;
      items.push({
        id: r.id,
        similarity: Number(r.similarity),
        source: r.source,
        a: side(a, 'A', b),
        b: side(b, 'B', a),
        mergeBlocked:
          a.type !== b.type
            ? 'type_mismatch'
            : a.stimulusGroupId || b.stimulusGroupId
              ? 'stimulus_member'
              : a._count.examQuestions + a._count.attemptItems > 0 &&
                  b._count.examQuestions + b._count.attemptItems > 0
                ? 'exam_references_both'
                : 'none',
      });
      nextCursor = r.id;
    }
    if (rows.length <= limit) {
      nextCursor =
        items.length >= limit && page.length > 0 && rows.length > limit ? nextCursor : null;
      break;
    }
    cursor = page[page.length - 1]?.id;
    nextCursor = cursor ?? null;
  }
  const openCount = await prisma.duplicatePair.count({ where });
  return { items, nextCursor, openCount };
}

// ───────── decisions ─────────

const VARIANT = z.enum([
  'EXACT_REPEAT',
  'REWORDED',
  'OPTIONS_CHANGED',
  'NUMBERS_CHANGED',
  'CONCEPT_SAME',
]);
const decisionSchema = z.discriminatedUnion('decision', [
  z.strictObject({ decision: z.literal('DISMISS'), pairId: uuid }),
  z.strictObject({ decision: z.literal('VARIANT'), pairId: uuid, variantType: VARIANT }),
  z.strictObject({ decision: z.literal('MERGE'), pairId: uuid, keep: z.enum(['A', 'B']) }),
]);

export type DuplicateError =
  | 'invalid'
  | 'not_found'
  | 'not_open'
  | 'type_mismatch'
  | 'stimulus_member'
  | 'has_exam_references'
  | 'survivor_archived'
  | 'different_families'
  | 'family_failed';
export type DuplicateResult<T> =
  | ({ ok: true } & T)
  | {
      ok: false;
      error: DuplicateError;
      issues?: ReturnType<typeof lfail>['issues'];
      references?: number;
    };

const dfail = (error: DuplicateError, references?: number) => ({
  ok: false as const,
  error,
  ...(references !== undefined ? { references } : {}),
});

/** Thrown inside the transaction so a refused step undoes the steps before it. */
class Rollback extends Error {
  constructor(readonly result: { ok: false; error: DuplicateError }) {
    super('rollback');
  }
}

async function lockPairAndQuestions(tx: Tx, pairId: string) {
  await tx.$queryRaw`SELECT id FROM "DuplicatePair" WHERE id = ${pairId}::uuid FOR UPDATE`;
  const pair = await tx.duplicatePair.findUnique({
    where: { id: pairId },
    select: { id: true, status: true, questionAId: true, questionBId: true },
  });
  if (!pair) return null;
  await tx.$queryRaw`SELECT id FROM "Question" WHERE id IN (${pair.questionAId}::uuid, ${pair.questionBId}::uuid) ORDER BY id FOR UPDATE`;
  return pair;
}

const resolved = (actor: QuestionActor, status: 'MERGED' | 'VARIANT' | 'DISMISSED') => ({
  status,
  resolvedById: actor.user.id,
  resolvedAt: new Date(),
});

/** Same printed question: move B's appearances and mappings to A, archive B (PRD J.5). Content Admin only. */
async function merge(
  tx: Tx,
  actor: QuestionActor,
  pair: { id: string; questionAId: string; questionBId: string },
  keep: 'A' | 'B',
) {
  const survivorId = keep === 'A' ? pair.questionAId : pair.questionBId;
  const loserId = keep === 'A' ? pair.questionBId : pair.questionAId;
  await assertQuestionScope(tx, actor, survivorId, 'question.edit');
  await assertQuestionScope(tx, actor, loserId, 'question.edit');
  const q = (id: string) =>
    tx.question.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        publicCode: true,
        type: true,
        status: true,
        stimulusGroupId: true,
        currentVersionId: true,
        _count: { select: { examQuestions: true, attemptItems: true } },
      },
    });
  const [survivor, loser] = [await q(survivorId), await q(loserId)];
  if (survivor.type !== loser.type) throw new Rollback(dfail('type_mismatch'));
  if (survivor.stimulusGroupId || loser.stimulusGroupId)
    throw new Rollback(dfail('stimulus_member'));
  if (survivor.status === 'ARCHIVED') throw new Rollback(dfail('survivor_archived'));
  const refs = loser._count.examQuestions + loser._count.attemptItems;
  if (refs > 0) throw new Rollback(dfail('has_exam_references', refs));

  // Appearances: delete B's rows and re-create them on A (the trigger forbids changing questionId, and the printed
  // version must belong to A). A source A already appears in keeps A's row; B's is dropped and recorded.
  const have = new Set(
    (
      await tx.questionAppearance.findMany({
        where: { questionId: survivorId },
        select: { examSourceId: true },
      })
    ).map((a) => a.examSourceId),
  );
  const theirs = await tx.questionAppearance.findMany({
    where: { questionId: loserId },
    orderBy: { sortKey: 'asc' },
    select: {
      id: true,
      examSourceId: true,
      questionNumberLabel: true,
      sortKey: true,
      marks: true,
      citation: true,
      verificationStatus: true,
      createdById: true,
      importBatchId: true,
      printedVersion: { select: { duplicateHash: true } },
    },
  });
  const survivorVersions = await tx.questionVersion.findMany({
    where: { questionId: survivorId },
    select: { id: true, duplicateHash: true },
  });
  const moved: Array<{ examSourceId: string; label: string }> = [];
  const dropped: Array<{ examSourceId: string; label: string; sortKey: number }> = [];
  for (const a of theirs) {
    await tx.questionAppearance.delete({ where: { id: a.id } });
    if (have.has(a.examSourceId)) {
      dropped.push({
        examSourceId: a.examSourceId,
        label: a.questionNumberLabel,
        sortKey: a.sortKey,
      });
      continue;
    }
    const printed =
      survivorVersions.find((v) => v.duplicateHash === a.printedVersion.duplicateHash)?.id ??
      survivor.currentVersionId;
    if (!printed) throw new Error('survivor has no version');
    await tx.questionAppearance.create({
      data: {
        id: uuidv7(),
        questionId: survivorId,
        printedVersionId: printed,
        examSourceId: a.examSourceId,
        questionNumberLabel: a.questionNumberLabel,
        sortKey: a.sortKey,
        marks: a.marks,
        citation: a.citation,
        verificationStatus: a.verificationStatus,
        createdById: a.createdById,
        importBatchId: a.importBatchId,
      },
    });
    have.add(a.examSourceId);
    moved.push({ examSourceId: a.examSourceId, label: a.questionNumberLabel });
  }

  // Mappings: B's classifications are added to A (never as primary when A already has one).
  const aMaps = await tx.questionAcademicMapping.findMany({
    where: { questionId: survivorId },
    select: { chapterId: true, topicId: true },
  });
  const bMaps = await tx.questionAcademicMapping.findMany({
    where: { questionId: loserId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    select: { chapterId: true, topicId: true },
  });
  let mappingsAdded = 0;
  for (const m of bMaps) {
    if (aMaps.some((x) => x.chapterId === m.chapterId && x.topicId === m.topicId)) continue;
    const hasPrimary = aMaps.length + mappingsAdded > 0;
    await tx.questionAcademicMapping.create({
      data: {
        id: uuidv7(),
        questionId: survivorId,
        chapterId: m.chapterId,
        topicId: m.topicId,
        isPrimary: !hasPrimary,
        source: 'EDITOR',
      },
    });
    mappingsAdded += 1;
  }

  // Family: B leaves its family (representative reassigned first, D.4.1); A takes B's place when A has none.
  const lm = await tx.familyMember.findUnique({
    where: { questionId: loserId },
    select: { familyId: true, variantType: true },
  });
  if (lm) {
    await tx.$queryRaw`SELECT id FROM "QuestionFamily" WHERE id = ${lm.familyId}::uuid FOR UPDATE`;
    await tx.$executeRaw`SELECT release_family_member(${loserId}::uuid)`;
    await tx.familyMember.delete({ where: { questionId: loserId } });
    const sm = await tx.familyMember.findUnique({
      where: { questionId: survivorId },
      select: { id: true },
    });
    if (!sm) {
      await tx.familyMember.create({
        data: {
          id: uuidv7(),
          familyId: lm.familyId,
          questionId: survivorId,
          variantType: lm.variantType,
          addedById: actor.user.id,
        },
      });
      await tx.questionFamily.updateMany({
        where: { id: lm.familyId, representativeQuestionId: null },
        data: { representativeQuestionId: survivorId },
      });
    }
  }

  // B is archived by the merge itself (a DRAFT may be merged away too, so this is not the E.1 `archive` transition).
  const before = loser.status;
  await tx.question.update({ where: { id: loserId }, data: { status: 'ARCHIVED' } });
  await refreshQuestionSearch(loserId, tx);
  await refreshQuestionSearch(survivorId, tx);
  const base = auditBase(actor);
  await writeAudit(tx, {
    ...base,
    action: 'question.merge.into',
    entityType: 'Question',
    entityId: survivorId,
    after: {
      absorbed: loser.publicCode,
      appearancesMoved: moved,
      appearancesDropped: dropped,
      mappingsAdded,
    },
  });
  await writeAudit(tx, {
    ...base,
    action: 'question.merge.away',
    entityType: 'Question',
    entityId: loserId,
    before: { status: before },
    after: { status: 'ARCHIVED', mergedInto: survivor.publicCode },
  });
  await tx.duplicatePair.update({ where: { id: pair.id }, data: resolved(actor, 'MERGED') });
  return {
    survivorCode: survivor.publicCode,
    loserCode: loser.publicCode,
    appearancesMoved: moved.length,
    appearancesDropped: dropped.length,
    mappingsAdded,
  };
}

/** Same / Variant / Different (PRD J.7). Merge needs `question.manage`; the other two need `question.edit`. */
export async function resolveDuplicatePair(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown,
): Promise<
  DuplicateResult<{
    decision: 'MERGE' | 'VARIANT' | 'DISMISS';
    survivorCode?: string;
    loserCode?: string;
    appearancesMoved?: number;
    appearancesDropped?: number;
    mappingsAdded?: number;
    publicChanged: boolean;
  }>
> {
  assertCan(actor, 'question.edit');
  const p = parseInput(decisionSchema, raw);
  if (!p.ok) return { ok: false, error: 'invalid', issues: p.issues };
  const d = p.data;
  if (d.decision === 'MERGE') assertCan(actor, 'question.manage');
  try {
    return await prisma.$transaction(async (tx) => {
      const pair = await lockPairAndQuestions(tx, d.pairId);
      if (!pair) return dfail('not_found');
      if (pair.status !== 'OPEN') return dfail('not_open');

      if (d.decision === 'MERGE') {
        const m = await merge(tx, actor, pair, d.keep);
        return { ok: true as const, decision: 'MERGE' as const, publicChanged: true, ...m };
      }

      await assertQuestionScope(tx, actor, pair.questionAId, 'question.edit');
      await assertQuestionScope(tx, actor, pair.questionBId, 'question.edit');
      if (d.decision === 'DISMISS') {
        await tx.duplicatePair.update({
          where: { id: pair.id },
          data: resolved(actor, 'DISMISSED'),
        });
        await writeAudit(tx, {
          ...auditBase(actor),
          action: 'duplicate.dismiss',
          entityType: 'DuplicatePair',
          entityId: pair.id,
          after: { a: pair.questionAId, b: pair.questionBId },
        });
        return { ok: true as const, decision: 'DISMISS' as const, publicChanged: false };
      }

      // VARIANT: link both into one family. Existing families are kept; two different ones are not merged silently.
      const inner = txAsPrisma(tx);
      const [ma, mb] = await Promise.all([
        tx.familyMember.findUnique({
          where: { questionId: pair.questionAId },
          select: { familyId: true },
        }),
        tx.familyMember.findUnique({
          where: { questionId: pair.questionBId },
          select: { familyId: true },
        }),
      ]);
      if (ma && mb && ma.familyId !== mb.familyId) return dfail('different_families');
      let familyId = ma?.familyId ?? mb?.familyId ?? null;
      if (!familyId) {
        const f = await createFamily(inner, actor, {});
        if (!f.ok) throw new Rollback(dfail('family_failed'));
        familyId = f.familyId;
      }
      for (const [questionId, member] of [
        [pair.questionAId, ma],
        [pair.questionBId, mb],
      ] as const) {
        if (member) continue;
        const r = await addFamilyMember(inner, actor, {
          familyId,
          questionId,
          variantType: d.variantType,
        });
        if (!r.ok) throw new Rollback(dfail('family_failed'));
      }
      await tx.duplicatePair.update({ where: { id: pair.id }, data: resolved(actor, 'VARIANT') });
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'duplicate.variant',
        entityType: 'DuplicatePair',
        entityId: pair.id,
        after: { familyId, variantType: d.variantType },
      });
      return { ok: true as const, decision: 'VARIANT' as const, publicChanged: true };
    }, TX_OPTIONS);
  } catch (e) {
    if (e instanceof Rollback) return e.result;
    if (e instanceof DomainError) throw e;
    throw e;
  }
}
