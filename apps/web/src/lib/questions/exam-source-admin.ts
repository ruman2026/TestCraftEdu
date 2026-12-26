import { Prisma, uuidv7, writeAudit, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import type { Tx } from '@/lib/academic/nodes';
import {
  TX_OPTIONS,
  assertCan,
  auditBase,
  lfail,
  mapLinkDbError,
  parseInput,
  uuid,
  type LResult,
} from './links-common';
import type { QuestionActor } from './service';

// ADM-11 / OV-28 (PRD J.2): the exam-source list and the "new year's papers" wizard. Content Admin / Super Admin only
// (`academic.manage`), the same gate as `createExamSource`. Board papers are always created with setCode = null (the
// `board_paper_no_set` CHECK holds, PRD D.4.2); `ALL_BOARDS` is just another exam body in the picker. No syllabus
// variant: founder policy Full-Syllabus-Only.

export const BULK_SOURCE_MAX = 500;
export const SOURCE_PAGE_MAX = 100;

const KIND = z.enum(['HSC_BOARD', 'SSC_BOARD', 'ADMISSION', 'TEST_EXAM', 'MODEL_TEST', 'OTHER']);
const SECTION = z.enum(['MCQ', 'CQ', 'COMBINED']);
const year = z.number().int().min(1900).max(2100);
const count = z.number().int().min(1).max(1000);

// ───────── read: ADM-11 list ─────────

const listSchema = z.strictObject({
  examBodyId: uuid.optional(),
  examYear: year.optional(),
  subjectId: uuid.optional(),
  paperId: uuid.optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED']).optional(),
  /** Appearances fewer than expected (or none when no count is set): the "what is still missing" view. */
  incomplete: z.boolean().optional(),
  cursor: uuid.optional(),
  limit: z.number().int().min(1).max(SOURCE_PAGE_MAX).optional(),
});
export type ExamSourceListQuery = z.input<typeof listSchema>;

export interface ExamSourceRowDTO {
  id: string;
  bodyNameBn: string;
  bodyCode: string;
  examYear: number;
  examKind: string;
  subjectNameBn: string;
  paperNameBn: string | null;
  section: 'MCQ' | 'CQ' | 'COMBINED';
  /** Empty for board papers (one canonical source, D.4.2). */
  setCode: string | null;
  unitCode: string | null;
  sessionLabel: string | null;
  /** `YYYY-MM-DD`, for the edit form. */
  examDate: string | null;
  citation: string | null;
  expectedQuestionCount: number | null;
  appearanceCount: number;
  complete: boolean;
  status: 'ACTIVE' | 'ARCHIVED';
}

/** A source is complete when its appearances reach the expected count, or exist at all when none is expected. */
export const sourceComplete = (appearances: number, expected: number | null): boolean =>
  expected != null ? appearances >= expected : appearances > 0;

export async function listExamSources(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown = {},
): Promise<
  | { ok: true; items: ExamSourceRowDTO[]; nextCursor: string | null }
  | { ok: false; error: 'invalid' }
> {
  assertCan(actor, 'academic.manage');
  const p = parseInput(listSchema, raw);
  if (!p.ok) return { ok: false, error: 'invalid' };
  const q = p.data;
  const limit = q.limit ?? 50;
  const where: Prisma.ExamSourceWhereInput = {
    ...(q.examBodyId ? { examBodyId: q.examBodyId } : {}),
    ...(q.examYear ? { examYear: q.examYear } : {}),
    ...(q.subjectId ? { subjectId: q.subjectId } : {}),
    ...(q.paperId ? { paperId: q.paperId } : {}),
    ...(q.status ? { status: q.status } : {}),
  };
  if (q.incomplete) {
    // Column-to-column comparison is not expressible in Prisma filters; resolve the ids in SQL (bounded), then page.
    const ids = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT es.id FROM "ExamSource" es
      LEFT JOIN (SELECT "examSourceId", count(*) AS c FROM "QuestionAppearance" GROUP BY 1) a
        ON a."examSourceId" = es.id
      WHERE es.status = 'ACTIVE'
        AND COALESCE(a.c, 0) < COALESCE(es."expectedQuestionCount", 1)
      LIMIT 5000`;
    where.id = { in: ids.map((r) => r.id) };
  }
  // Keyset on the full sort key, not on `id` alone: UUIDv7 ids follow creation time, and a 2025 paper created before a
  // 2026 one sorts AFTER it, so `id > cursor` would skip every older year when paging.
  let after: Prisma.ExamSourceWhereInput = {};
  if (q.cursor) {
    const c = await prisma.examSource.findUnique({
      where: { id: q.cursor },
      select: { examYear: true, examBody: { select: { sortOrder: true } } },
    });
    if (!c) return { ok: false, error: 'invalid' };
    const bodyOrder = c.examBody.sortOrder;
    after = {
      OR: [
        { examYear: { lt: c.examYear } },
        { examYear: c.examYear, examBody: { sortOrder: { gt: bodyOrder } } },
        { examYear: c.examYear, examBody: { sortOrder: bodyOrder }, id: { gt: q.cursor } },
      ],
    };
  }
  const rows = await prisma.examSource.findMany({
    where: { AND: [where, after] },
    orderBy: [{ examYear: 'desc' }, { examBody: { sortOrder: 'asc' } }, { id: 'asc' }],
    take: limit + 1,
    select: {
      id: true,
      examYear: true,
      examKind: true,
      section: true,
      setCode: true,
      unitCode: true,
      sessionLabel: true,
      examDate: true,
      citation: true,
      expectedQuestionCount: true,
      status: true,
      examBody: { select: { nameBn: true, code: true } },
      subject: { select: { nameBn: true } },
      paper: { select: { nameBn: true } },
      _count: { select: { appearances: true } },
    },
  });
  const page = rows.slice(0, limit);
  return {
    ok: true,
    items: page.map((r) => ({
      id: r.id,
      bodyNameBn: r.examBody.nameBn,
      bodyCode: r.examBody.code,
      examYear: r.examYear,
      examKind: r.examKind,
      subjectNameBn: r.subject.nameBn,
      paperNameBn: r.paper?.nameBn ?? null,
      section: r.section,
      setCode: r.setCode,
      unitCode: r.unitCode,
      sessionLabel: r.sessionLabel,
      examDate: r.examDate ? r.examDate.toISOString().slice(0, 10) : null,
      citation: r.citation,
      expectedQuestionCount: r.expectedQuestionCount,
      appearanceCount: r._count.appearances,
      complete: sourceComplete(r._count.appearances, r.expectedQuestionCount),
      status: r.status,
    })),
    nextCursor: rows.length > limit ? (page[page.length - 1]?.id ?? null) : null,
  };
}

// ───────── OV-28: bulk create ─────────

const bulkSchema = z.strictObject({
  examYear: year,
  examKind: KIND,
  /** Boards (or other bodies) the papers were set for; `ALL_BOARDS` is a body like any other. */
  examBodyIds: z.array(uuid).min(1).max(20),
  papers: z
    .array(
      z.strictObject({
        paperId: uuid,
        sections: z
          .array(
            z.strictObject({
              section: SECTION,
              expectedQuestionCount: count.nullable().optional(),
            }),
          )
          .min(1)
          .max(3),
      }),
    )
    .min(1)
    .max(60),
  sessionLabel: z.string().trim().min(1).max(200).nullable().optional(),
});
export type BulkSourceInput = z.input<typeof bulkSchema>;

export interface PlannedSource {
  examBodyId: string;
  bodyNameBn: string;
  paperId: string;
  paperNameBn: string;
  subjectId: string;
  section: 'MCQ' | 'CQ' | 'COMBINED';
  expectedQuestionCount: number | null;
  /** Already in the database: skipped, never overwritten. */
  exists: boolean;
}
export interface BulkSourcePlan {
  rows: PlannedSource[];
  toCreate: number;
  existing: number;
}

async function planBulk(
  tx: Tx,
  d: z.infer<typeof bulkSchema>,
): Promise<
  LResult<{ plan: BulkSourcePlan; refs: Map<string, { levelId: string; cvId: string | null }> }>
> {
  const total = d.examBodyIds.length * d.papers.reduce((n, p) => n + p.sections.length, 0);
  if (total > BULK_SOURCE_MAX)
    return lfail('too_many', [
      { path: 'papers', code: 'TOO_MANY', message: `at most ${BULK_SOURCE_MAX} sources per run` },
    ]);
  const bodies = await tx.examBody.findMany({
    where: { id: { in: d.examBodyIds } },
    select: { id: true, nameBn: true, status: true, sortOrder: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  if (bodies.length !== new Set(d.examBodyIds).size)
    return lfail('not_found', [
      { path: 'examBodyIds', code: 'NOT_FOUND', message: 'no such exam body' },
    ]);
  if (bodies.some((b) => b.status === 'ARCHIVED'))
    return lfail('source_archived', [
      {
        path: 'examBodyIds',
        code: 'ARCHIVED',
        message: 'an archived exam body cannot get new papers',
      },
    ]);
  const paperIds = [...new Set(d.papers.map((p) => p.paperId))];
  const papers = await tx.paper.findMany({
    where: { id: { in: paperIds } },
    select: {
      id: true,
      nameBn: true,
      status: true,
      paperNo: true,
      subjectId: true,
      subject: {
        select: { curriculumVersionId: true, curriculumVersion: { select: { levelId: true } } },
      },
    },
  });
  if (papers.length !== paperIds.length)
    return lfail('not_found', [{ path: 'papers', code: 'NOT_FOUND', message: 'no such paper' }]);
  if (papers.some((p) => p.status === 'ARCHIVED'))
    return lfail('source_archived', [
      { path: 'papers', code: 'ARCHIVED', message: 'an archived paper cannot get new sources' },
    ]);
  const existing = await tx.examSource.findMany({
    where: {
      examBodyId: { in: d.examBodyIds },
      examKind: d.examKind,
      examYear: d.examYear,
      paperId: { in: paperIds },
      setCode: null,
      unitCode: null,
    },
    select: { examBodyId: true, paperId: true, section: true },
  });
  const have = new Set(existing.map((e) => `${e.examBodyId}|${e.paperId}|${e.section}`));
  const paperById = new Map(papers.map((p) => [p.id, p]));
  const rows: PlannedSource[] = [];
  const refs = new Map<string, { levelId: string; cvId: string | null }>();
  for (const body of bodies)
    for (const p of d.papers) {
      const paper = paperById.get(p.paperId);
      if (!paper) continue;
      refs.set(paper.id, {
        levelId: paper.subject.curriculumVersion.levelId,
        cvId: paper.subject.curriculumVersionId,
      });
      for (const s of p.sections)
        rows.push({
          examBodyId: body.id,
          bodyNameBn: body.nameBn,
          paperId: paper.id,
          paperNameBn: paper.nameBn,
          subjectId: paper.subjectId,
          section: s.section,
          expectedQuestionCount: s.expectedQuestionCount ?? null,
          exists: have.has(`${body.id}|${paper.id}|${s.section}`),
        });
    }
  const toCreate = rows.filter((r) => !r.exists).length;
  return { ok: true, plan: { rows, toCreate, existing: rows.length - toCreate }, refs };
}

/** OV-28 step 2: what would be created and what already exists. Read-only. */
export async function previewBulkExamSources(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown,
): Promise<LResult<{ plan: BulkSourcePlan }>> {
  assertCan(actor, 'academic.manage');
  const p = parseInput(bulkSchema, raw);
  if (!p.ok) return lfail('invalid', p.issues);
  const r = await prisma.$transaction((tx) => planBulk(tx, p.data), TX_OPTIONS);
  return r.ok ? { ok: true, plan: r.plan } : r;
}

/**
 * OV-28 step 3: create every missing source in ONE transaction (all or nothing) and list what was skipped because it
 * already existed. Existing sources are never edited. A concurrent duplicate is skipped by the natural-key index.
 */
export async function bulkCreateExamSources(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown,
): Promise<LResult<{ created: number; skipped: PlannedSource[] }>> {
  assertCan(actor, 'academic.manage');
  const p = parseInput(bulkSchema, raw);
  if (!p.ok) return lfail('invalid', p.issues);
  const d = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      const planned = await planBulk(tx, d);
      if (!planned.ok) return planned;
      const fresh = planned.plan.rows.filter((r) => !r.exists);
      const created = await tx.examSource.createMany({
        data: fresh.flatMap((r) => {
          const ref = planned.refs.get(r.paperId);
          if (!ref) return [];
          return [
            {
              id: uuidv7(),
              examBodyId: r.examBodyId,
              levelId: ref.levelId,
              curriculumVersionId: ref.cvId,
              examKind: d.examKind,
              examYear: d.examYear,
              subjectId: r.subjectId,
              paperId: r.paperId,
              section: r.section,
              setCode: null, // board papers: one canonical source (board_paper_no_set)
              unitCode: null,
              sessionLabel: d.sessionLabel ?? null,
              expectedQuestionCount: r.expectedQuestionCount,
            },
          ];
        }),
        skipDuplicates: true,
      });
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'examsource.bulk_create',
        entityType: 'ExamSourceBatch',
        entityId: uuidv7(),
        after: {
          examYear: d.examYear,
          examKind: d.examKind,
          bodies: d.examBodyIds.length,
          planned: planned.plan.rows.length,
          created: created.count,
          skipped: planned.plan.rows.length - created.count,
        },
      });
      return {
        ok: true as const,
        created: created.count,
        skipped: planned.plan.rows.filter((r) => r.exists),
      };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapLinkDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}
