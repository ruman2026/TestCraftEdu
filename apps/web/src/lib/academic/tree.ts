import type { AcademicNodeDTO, NodeKind } from '@/dto/admin/academic';

/** Pure helpers over the DTO tree. They return new trees; nothing is mutated. */
export const CHILD_KIND: Record<NodeKind, NodeKind | null> = {
  level: 'curriculum',
  curriculum: 'subject',
  subject: 'paper',
  paper: 'chapter',
  chapter: 'topic',
  topic: null,
};

export function findNode(nodes: readonly AcademicNodeDTO[], id: string): AcademicNodeDTO | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = findNode(n.children, id);
    if (hit) return hit;
  }
  return null;
}

export function mapNode(
  nodes: readonly AcademicNodeDTO[],
  id: string,
  fn: (n: AcademicNodeDTO) => AcademicNodeDTO,
): AcademicNodeDTO[] {
  return nodes.map((n) => (n.id === id ? fn(n) : { ...n, children: mapNode(n.children, id, fn) }));
}

/** Replace the children of `parentId` (null = the roots). */
export function setChildren(
  nodes: readonly AcademicNodeDTO[],
  parentId: string | null,
  children: AcademicNodeDTO[],
): AcademicNodeDTO[] {
  return parentId === null ? children : mapNode(nodes, parentId, (n) => ({ ...n, children }));
}

export function countDescendants(n: AcademicNodeDTO): number {
  return n.children.reduce((sum, c) => sum + 1 + countDescendants(c), 0);
}

/** All ids that have children (for "expand all" in the gallery). */
export function parentIds(nodes: readonly AcademicNodeDTO[]): string[] {
  return nodes.flatMap((n) => (n.children.length ? [n.id, ...parentIds(n.children)] : []));
}
