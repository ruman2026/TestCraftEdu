import type { PrismaClient } from '@hsc/db';
import type { NodeKind, NodeStatus } from '@/dto/admin/academic';
import { DomainError } from '@/lib/auth/errors';

export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/** One place that knows which table each node kind lives in. Explicit switches keep every query typed. */
export interface Sibling {
  id: string;
  sortOrder: number;
}
export interface NodeRow {
  id: string;
  nameBn: string;
  nameEn: string;
  status: NodeStatus;
  sortOrder: number;
}

const orderBy = [{ sortOrder: 'asc' }, { createdAt: 'asc' }] as const;
const cols = { id: true, nameBn: true, nameEn: true, status: true, sortOrder: true } as const;

function needParent(kind: NodeKind, parentId: string | null): string {
  if (parentId === null) throw new DomainError('NOT_FOUND'); // only levels have no parent
  void kind;
  return parentId;
}

/** Children of `parentId` (roots for levels), in display order. */
export async function listSiblings(
  tx: Tx,
  kind: NodeKind,
  parentId: string | null,
): Promise<Sibling[]> {
  const select = { id: true, sortOrder: true } as const;
  switch (kind) {
    case 'level':
      return tx.level.findMany({ select, orderBy: [...orderBy] });
    case 'curriculum': {
      // No sortOrder column (PRD D.2): curricula are chronological, so the rank is derived.
      const rows = await tx.curriculumVersion.findMany({
        where: { levelId: needParent(kind, parentId) },
        select: { id: true },
        orderBy: [{ effectiveFromYear: 'asc' }, { createdAt: 'asc' }],
      });
      return rows.map((r, i) => ({ id: r.id, sortOrder: i + 1 }));
    }
    case 'subject':
      return tx.subject.findMany({
        where: { curriculumVersionId: needParent(kind, parentId) },
        select,
        orderBy: [...orderBy],
      });
    case 'paper':
      return tx.paper.findMany({
        where: { subjectId: needParent(kind, parentId) },
        select,
        orderBy: [...orderBy],
      });
    case 'chapter':
      return tx.chapter.findMany({
        where: { paperId: needParent(kind, parentId) },
        select,
        orderBy: [...orderBy],
      });
    case 'topic':
      return tx.topic.findMany({
        where: { chapterId: needParent(kind, parentId) },
        select,
        orderBy: [...orderBy],
      });
  }
}

export async function getNodeRow(tx: Tx, kind: NodeKind, id: string): Promise<NodeRow> {
  const row = await (async () => {
    switch (kind) {
      case 'level':
        return tx.level.findUnique({ where: { id }, select: cols });
      case 'curriculum':
        return tx.curriculumVersion
          .findUnique({
            where: { id },
            select: { id: true, nameBn: true, nameEn: true, status: true },
          })
          .then((r) => (r ? { ...r, sortOrder: 0 } : null));
      case 'subject':
        return tx.subject.findUnique({ where: { id }, select: cols });
      case 'paper':
        return tx.paper.findUnique({ where: { id }, select: cols });
      case 'chapter':
        return tx.chapter.findUnique({ where: { id }, select: cols });
      case 'topic':
        return tx.topic.findUnique({ where: { id }, select: cols });
    }
  })();
  if (!row) throw new DomainError('NOT_FOUND');
  return row;
}

/** Confirms the parent of a new node exists in the right table. */
export async function assertParentExists(tx: Tx, kind: NodeKind, parentId: string | null) {
  if (kind === 'level') {
    if (parentId !== null) throw new DomainError('NOT_FOUND');
    return;
  }
  const parentKind = PARENT_KIND[kind];
  await getNodeRow(tx, parentKind, needParent(kind, parentId));
}

export const PARENT_KIND: Record<Exclude<NodeKind, 'level'>, NodeKind> = {
  curriculum: 'level',
  subject: 'curriculum',
  paper: 'subject',
  chapter: 'paper',
  topic: 'chapter',
};

export async function setSortOrder(tx: Tx, kind: NodeKind, id: string, sortOrder: number) {
  const data = { sortOrder };
  switch (kind) {
    case 'level':
      await tx.level.update({ where: { id }, data });
      return;
    case 'curriculum':
      throw new DomainError('NOT_FOUND'); // curricula are ordered by effectiveFromYear, never by hand
    case 'subject':
      await tx.subject.update({ where: { id }, data });
      return;
    case 'paper':
      await tx.paper.update({ where: { id }, data });
      return;
    case 'chapter':
      await tx.chapter.update({ where: { id }, data });
      return;
    case 'topic':
      await tx.topic.update({ where: { id }, data });
      return;
  }
}

export async function setNodeFields(
  tx: Tx,
  kind: NodeKind,
  id: string,
  data: { nameBn?: string; nameEn?: string; status?: NodeStatus },
) {
  switch (kind) {
    case 'level':
      await tx.level.update({ where: { id }, data });
      return;
    case 'curriculum':
      await tx.curriculumVersion.update({ where: { id }, data });
      return;
    case 'subject':
      await tx.subject.update({ where: { id }, data });
      return;
    case 'paper':
      await tx.paper.update({ where: { id }, data });
      return;
    case 'chapter':
      await tx.chapter.update({ where: { id }, data });
      return;
    case 'topic':
      await tx.topic.update({ where: { id }, data });
      return;
  }
}

/** Ids one level below `parentIds` (for the archive impact count). Topics have no children. */
export async function childIdsOf(
  tx: Tx,
  kind: NodeKind,
  parentIds: string[],
): Promise<{ kind: NodeKind; ids: string[] } | null> {
  if (parentIds.length === 0) return null;
  const select = { id: true } as const;
  switch (kind) {
    case 'level':
      return {
        kind: 'curriculum',
        ids: (
          await tx.curriculumVersion.findMany({ where: { levelId: { in: parentIds } }, select })
        ).map((r) => r.id),
      };
    case 'curriculum':
      return {
        kind: 'subject',
        ids: (
          await tx.subject.findMany({ where: { curriculumVersionId: { in: parentIds } }, select })
        ).map((r) => r.id),
      };
    case 'subject':
      return {
        kind: 'paper',
        ids: (await tx.paper.findMany({ where: { subjectId: { in: parentIds } }, select })).map(
          (r) => r.id,
        ),
      };
    case 'paper':
      return {
        kind: 'chapter',
        ids: (await tx.chapter.findMany({ where: { paperId: { in: parentIds } }, select })).map(
          (r) => r.id,
        ),
      };
    case 'chapter':
      return {
        kind: 'topic',
        ids: (await tx.topic.findMany({ where: { chapterId: { in: parentIds } }, select })).map(
          (r) => r.id,
        ),
      };
    case 'topic':
      return null;
  }
}
