import { writeAudit, uuidv7, type PrismaClient } from '@hsc/db';
import type {
  ActionResult,
  ArchiveImpactDTO,
  ExamBodyFormValues,
  NodeFormValues,
  NodeKind,
  NodeStatus,
} from '@/dto/admin/academic';
import { authorize, type AuthUser } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { mapDbError } from './db-errors';
import { examBodyCounts, questionCountForNode, sourceCountForNode } from './question-counts';
import {
  assertParentExists,
  childIdsOf,
  getNodeRow,
  listSiblings,
  setNodeFields,
  setSortOrder,
  type Tx,
} from './nodes';
import {
  examBodyFormSchema,
  idSchema,
  kindSchema,
  nodeFormSchema,
  validateCreate,
  validateExamBodyCreate,
  validateFreePreview,
  validateYears,
} from './validate';

export interface AcademicActor {
  user: AuthUser;
  /** HMAC of the client IP (never the raw IP). */
  ipHash: string | null;
}

const OK: ActionResult = { ok: true };
const GENERIC: ActionResult = { ok: false, error: 'generic' };

/** Authorization first, before any data access (PRD L.10). Default deny. */
function assertCan(actor: AcademicActor): void {
  if (!authorize(actor.user, 'academic.manage').ok) throw new DomainError('FORBIDDEN');
}

function audit(actor: AcademicActor) {
  const role = actor.user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'CONTENT_ADMIN';
  return {
    actorId: actor.user.id,
    actorRole: role as 'SUPER_ADMIN' | 'CONTENT_ADMIN',
    ipHash: actor.ipHash,
  };
}

const ENTITY: Record<NodeKind, string> = {
  level: 'Level',
  curriculum: 'CurriculumVersion',
  subject: 'Subject',
  paper: 'Paper',
  chapter: 'Chapter',
  topic: 'Topic',
};

/** Runs one transaction; expected refusals become field errors, anything else propagates. */
async function run(
  prisma: PrismaClient,
  fn: (tx: Tx) => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    return await prisma.$transaction(fn);
  } catch (e) {
    const mapped = mapDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

async function nextSortOrder(tx: Tx, kind: NodeKind, parentId: string | null): Promise<number> {
  const sibs = await listSiblings(tx, kind, parentId);
  return sibs.reduce((m, s) => Math.max(m, s.sortOrder), 0) + 1;
}

// ───────────────────────────── academic nodes ─────────────────────────────

export async function createNode(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { parentId: string | null; kind: unknown; values: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const kind = kindSchema.safeParse(raw.kind);
  const values = nodeFormSchema.safeParse(raw.values);
  const parentId = raw.parentId === null ? null : idSchema.safeParse(raw.parentId).data;
  if (!kind.success || !values.success || parentId === undefined)
    return { ok: false, error: 'invalid' };
  const checked = validateCreate(kind.data, values.data);
  if (!checked.ok) return checked;
  const d = checked.data;
  const k = kind.data;

  return run(prisma, async (tx) => {
    await assertParentExists(tx, k, parentId);
    const id = uuidv7();
    const sortOrder = await nextSortOrder(tx, k, parentId);
    const base = { id, nameBn: d.nameBn, nameEn: d.nameEn, status: d.status, sortOrder };
    switch (k) {
      case 'level':
        await tx.level.create({ data: { ...base, code: d.code, slug: d.slug } });
        break;
      case 'curriculum':
        // No sortOrder column: curricula are ordered by effectiveFromYear (PRD D.2).
        await tx.curriculumVersion.create({
          data: {
            id,
            nameBn: d.nameBn,
            nameEn: d.nameEn,
            status: d.status,
            levelId: parentId as string,
            code: d.code,
            effectiveFromYear: d.fromYear as number,
            effectiveToYear: d.toYear,
          },
        });
        break;
      case 'subject':
        await tx.subject.create({
          data: { ...base, curriculumVersionId: parentId as string, code: d.code, slug: d.slug },
        });
        if (d.groups.length > 0)
          await tx.subjectGroup.createMany({
            data: d.groups.map((g) => ({
              subjectId: id,
              groupId: g.groupId,
              isCompulsory: g.isCompulsory,
            })),
          });
        break;
      case 'paper':
        await tx.paper.create({
          data: {
            ...base,
            subjectId: parentId as string,
            paperNo: d.number as number,
            slug: d.slug,
          },
        });
        break;
      case 'chapter':
        await tx.chapter.create({
          data: {
            ...base,
            paperId: parentId as string,
            chapterNo: d.number as number,
            slug: d.slug,
            freePreviewPercent: d.freePreviewPercent,
          },
        });
        break;
      case 'topic':
        await tx.topic.create({ data: { ...base, chapterId: parentId as string, slug: d.slug } });
        break;
    }
    await writeAudit(tx, {
      ...audit(actor),
      action: 'academic.node.create',
      entityType: ENTITY[k],
      entityId: id,
      after: {
        kind: k,
        parentId,
        code: d.code || undefined,
        slug: d.slug || undefined,
        number: d.number ?? undefined,
        nameBn: d.nameBn,
        nameEn: d.nameEn,
        status: d.status,
        freePreviewPercent: k === 'chapter' ? d.freePreviewPercent : undefined,
      },
    });
    return OK;
  });
}

/** Edit: names, status, curriculum years, subject groups. Keys (code, slug, number, parent) are never accepted. */
export async function updateNode(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { id: unknown; kind: unknown; values: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const id = idSchema.safeParse(raw.id);
  const kind = kindSchema.safeParse(raw.kind);
  const v = nodeFormSchema.safeParse(raw.values);
  if (!id.success || !kind.success || !v.success) return { ok: false, error: 'invalid' };
  if (!v.data.nameBn) return { ok: false, error: 'required', field: 'nameBn' };
  if (!v.data.nameEn) return { ok: false, error: 'required', field: 'nameEn' };
  const years = validateYears(kind.data, v.data);
  if (!years.ok) return years;
  const preview = validateFreePreview(kind.data, v.data);
  if (!preview.ok) return preview;
  const k = kind.data;

  return run(prisma, async (tx) => {
    const before = await getNodeRow(tx, k, id.data);
    await setNodeFields(tx, k, id.data, {
      nameBn: v.data.nameBn,
      nameEn: v.data.nameEn,
      status: v.data.status,
    });
    let previewBefore: number | null | undefined;
    if (k === 'chapter') {
      previewBefore = (
        await tx.chapter.findUniqueOrThrow({
          where: { id: id.data },
          select: { freePreviewPercent: true },
        })
      ).freePreviewPercent;
      await tx.chapter.update({
        where: { id: id.data },
        data: { freePreviewPercent: preview.percent },
      });
    }
    if (k === 'curriculum')
      await tx.curriculumVersion.update({
        where: { id: id.data },
        data: { effectiveFromYear: years.fromYear as number, effectiveToYear: years.toYear },
      });
    if (k === 'subject') await syncGroups(tx, id.data, v.data.groups);
    await writeAudit(tx, {
      ...audit(actor),
      action: 'academic.node.update',
      entityType: ENTITY[k],
      entityId: id.data,
      before: {
        nameBn: before.nameBn,
        nameEn: before.nameEn,
        status: before.status,
        freePreviewPercent: previewBefore,
      },
      after: {
        nameBn: v.data.nameBn,
        nameEn: v.data.nameEn,
        status: v.data.status,
        freePreviewPercent: k === 'chapter' ? preview.percent : undefined,
        groups: k === 'subject' ? v.data.groups : undefined,
        effectiveFromYear: years.fromYear ?? undefined,
        effectiveToYear: years.toYear,
      },
    });
    return OK;
  });
}

async function syncGroups(
  tx: Tx,
  subjectId: string,
  desired: { groupId: string; isCompulsory: boolean }[],
) {
  const have = await tx.subjectGroup.findMany({
    where: { subjectId },
    select: { groupId: true, isCompulsory: true },
  });
  const want = new Map(desired.map((g) => [g.groupId, g.isCompulsory]));
  for (const h of have) {
    if (!want.has(h.groupId))
      await tx.subjectGroup.delete({
        where: { subjectId_groupId: { subjectId, groupId: h.groupId } },
      });
    else if (want.get(h.groupId) !== h.isCompulsory)
      await tx.subjectGroup.update({
        where: { subjectId_groupId: { subjectId, groupId: h.groupId } },
        data: { isCompulsory: want.get(h.groupId) as boolean },
      });
  }
  const haveIds = new Set(have.map((h) => h.groupId));
  const add = desired.filter((g) => !haveIds.has(g.groupId));
  if (add.length > 0)
    await tx.subjectGroup.createMany({
      data: add.map((g) => ({ subjectId, groupId: g.groupId, isCompulsory: g.isCompulsory })),
    });
}

export async function renameNode(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { id: unknown; kind: unknown; nameBn: unknown; nameEn: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const id = idSchema.safeParse(raw.id);
  const kind = kindSchema.safeParse(raw.kind);
  const names = nodeFormSchema.pick({ nameBn: true, nameEn: true }).safeParse(raw);
  if (!id.success || !kind.success || !names.success) return { ok: false, error: 'invalid' };
  if (!names.data.nameBn) return { ok: false, error: 'required', field: 'nameBn' };
  if (!names.data.nameEn) return { ok: false, error: 'required', field: 'nameEn' };
  const k = kind.data;
  return run(prisma, async (tx) => {
    const before = await getNodeRow(tx, k, id.data);
    await setNodeFields(tx, k, id.data, names.data);
    await writeAudit(tx, {
      ...audit(actor),
      action: 'academic.node.rename',
      entityType: ENTITY[k],
      entityId: id.data,
      before: { nameBn: before.nameBn, nameEn: before.nameEn },
      after: names.data,
    });
    return OK;
  });
}

/** Status only. No cascade: children keep their own status and visibility is computed from ancestors (Q5). */
export async function setNodeStatus(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { id: unknown; kind: unknown; status: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const id = idSchema.safeParse(raw.id);
  const kind = kindSchema.safeParse(raw.kind);
  const status = nodeFormSchema.shape.status.safeParse(raw.status);
  if (!id.success || !kind.success || !status.success) return { ok: false, error: 'invalid' };
  const k = kind.data;
  return run(prisma, async (tx) => {
    const before = await getNodeRow(tx, k, id.data);
    if (before.status === status.data) return OK;
    await setNodeFields(tx, k, id.data, { status: status.data });
    await writeAudit(tx, {
      ...audit(actor),
      action: 'academic.node.status',
      entityType: ENTITY[k],
      entityId: id.data,
      before: { status: before.status },
      after: { status: status.data },
    });
    return OK;
  });
}

/** New sibling order. Serialized per parent with an advisory lock; the ids must be exactly the current children. */
export async function reorderNodes(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { parentId: unknown; kind: unknown; orderedIds: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const kind = kindSchema.safeParse(raw.kind);
  const parentId = raw.parentId === null ? null : idSchema.safeParse(raw.parentId).data;
  const ordered = idSchema.array().max(500).safeParse(raw.orderedIds);
  if (!kind.success || parentId === undefined || !ordered.success)
    return { ok: false, error: 'invalid' };
  if (kind.data === 'curriculum') return { ok: false, error: 'invalid' }; // chronological, no manual order
  const k = kind.data;
  return run(prisma, async (tx) => {
    const lockKey = `academic-reorder:${k}:${parentId ?? 'root'}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
    const current = await listSiblings(tx, k, parentId);
    const same =
      current.length === ordered.data.length &&
      new Set(ordered.data).size === ordered.data.length &&
      current.every((c) => ordered.data.includes(c.id));
    if (!same) return GENERIC; // stale list: someone else changed the siblings; the page reloads
    const before = current.map((c) => c.id);
    for (const [i, nodeId] of ordered.data.entries()) {
      if (current.find((c) => c.id === nodeId)?.sortOrder !== i + 1)
        await setSortOrder(tx, k, nodeId, i + 1);
    }
    if (before.join() !== ordered.data.join())
      await writeAudit(tx, {
        ...audit(actor),
        action: 'academic.node.reorder',
        entityType: ENTITY[k],
        entityId: parentId ?? 'root',
        before: { order: before },
        after: { order: ordered.data },
      });
    return OK;
  });
}

/** OV-02 numbers: live questions mapped at or below the node, nodes below it, and ACTIVE exam sources using it. */
export async function nodeImpact(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { id: unknown; kind: unknown },
): Promise<ArchiveImpactDTO> {
  assertCan(actor);
  const id = idSchema.parse(raw.id);
  const kind = kindSchema.parse(raw.kind);
  return prisma.$transaction(async (tx) => {
    await getNodeRow(tx, kind, id);
    let descendants = 0;
    let level: { kind: NodeKind; ids: string[] } | null = { kind, ids: [id] };
    while (level) {
      level = await childIdsOf(tx, level.kind, level.ids);
      if (level) descendants += level.ids.length;
      if (level && level.ids.length === 0) break;
    }
    return {
      questionCount: await questionCountForNode(tx, kind, id),
      descendantCount: descendants,
      sourceCount: await sourceCountForNode(tx, kind, id),
    };
  });
}

// ───────────────────────────── exam bodies ─────────────────────────────

/** ALL_BOARDS carries combined-paper imports and the board selector: it can never be archived (founder, Gate 1). */
export const PROTECTED_EXAM_BODY_CODE = 'ALL_BOARDS';

export async function createExamBody(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { values: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const v = examBodyFormSchema.safeParse(raw.values);
  if (!v.success) return { ok: false, error: 'invalid' };
  const checked = validateExamBodyCreate(v.data);
  if (!checked.ok) return checked;
  if (v.data.code === PROTECTED_EXAM_BODY_CODE && v.data.status === 'ARCHIVED')
    return { ok: false, error: 'all_boards_protected' };
  return run(prisma, async (tx) => {
    const max = await tx.examBody.aggregate({ _max: { sortOrder: true } });
    const id = uuidv7();
    await tx.examBody.create({ data: { id, ...v.data, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await writeAudit(tx, {
      ...audit(actor),
      action: 'examBody.create',
      entityType: 'ExamBody',
      entityId: id,
      after: v.data,
    });
    return OK;
  });
}

/** Edit: names and status only. Type, code and slug are read-only after creation. */
export async function updateExamBody(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { id: unknown; values: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const id = idSchema.safeParse(raw.id);
  const v = examBodyFormSchema.safeParse(raw.values);
  if (!id.success || !v.success) return { ok: false, error: 'invalid' };
  if (!v.data.nameBn) return { ok: false, error: 'required', field: 'nameBn' };
  if (!v.data.nameEn) return { ok: false, error: 'required', field: 'nameEn' };
  return run(prisma, async (tx) => {
    const before = await tx.examBody.findUnique({
      where: { id: id.data },
      select: { code: true, nameBn: true, nameEn: true, status: true },
    });
    if (!before) return GENERIC;
    if (before.code === PROTECTED_EXAM_BODY_CODE && v.data.status === 'ARCHIVED')
      return { ok: false, error: 'all_boards_protected', field: undefined };
    await tx.examBody.update({
      where: { id: id.data },
      data: { nameBn: v.data.nameBn, nameEn: v.data.nameEn, status: v.data.status },
    });
    await writeAudit(tx, {
      ...audit(actor),
      action: 'examBody.update',
      entityType: 'ExamBody',
      entityId: id.data,
      before: { nameBn: before.nameBn, nameEn: before.nameEn, status: before.status },
      after: { nameBn: v.data.nameBn, nameEn: v.data.nameEn, status: v.data.status },
    });
    return OK;
  });
}

export async function setExamBodyStatus(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { id: unknown; status: unknown },
): Promise<ActionResult> {
  assertCan(actor);
  const id = idSchema.safeParse(raw.id);
  const status = examBodyFormSchema.shape.status.safeParse(raw.status);
  if (!id.success || !status.success) return { ok: false, error: 'invalid' };
  return run(prisma, async (tx) => {
    const before = await tx.examBody.findUnique({
      where: { id: id.data },
      select: { code: true, status: true },
    });
    if (!before) return GENERIC;
    if (before.code === PROTECTED_EXAM_BODY_CODE && status.data === 'ARCHIVED')
      return { ok: false, error: 'all_boards_protected' };
    if (before.status === status.data) return OK;
    await tx.examBody.update({ where: { id: id.data }, data: { status: status.data } });
    await writeAudit(tx, {
      ...audit(actor),
      action: 'examBody.status',
      entityType: 'ExamBody',
      entityId: id.data,
      before: { status: before.status },
      after: { status: status.data },
    });
    return OK;
  });
}

export async function examBodyImpact(
  prisma: PrismaClient,
  actor: AcademicActor,
  raw: { id: unknown },
): Promise<ArchiveImpactDTO> {
  assertCan(actor);
  const id = idSchema.parse(raw.id);
  const body = await prisma.examBody.findUnique({ where: { id }, select: { id: true } });
  if (!body) throw new DomainError('NOT_FOUND');
  return { ...(await examBodyCounts(prisma, id)), descendantCount: 0 };
}

export type { ExamBodyFormValues, NodeFormValues, NodeStatus };
