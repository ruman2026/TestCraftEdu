/** Sibling ordering helpers. Order is `sortOrder`; the list order is the truth and ranks are 1..n. */
export interface Orderable {
  id: string;
  sortOrder: number;
}

function renumber<T extends Orderable>(list: T[]): T[] {
  return list.map((n, i) => (n.sortOrder === i + 1 ? n : { ...n, sortOrder: i + 1 }));
}

/** Move one sibling up (-1) or down (+1). Out-of-range or unknown ids return the list unchanged. */
export function moveSibling<T extends Orderable>(list: readonly T[], id: string, dir: -1 | 1): T[] {
  const from = list.findIndex((n) => n.id === id);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (!item) return [...list];
  next.splice(to, 0, item);
  return renumber(next);
}

/** Drag-and-drop: put `id` at the position currently held by `targetId`. */
export function moveBefore<T extends Orderable>(
  list: readonly T[],
  id: string,
  targetId: string,
): T[] {
  if (id === targetId) return [...list];
  const from = list.findIndex((n) => n.id === id);
  const target = list.findIndex((n) => n.id === targetId);
  if (from < 0 || target < 0) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (!item) return [...list];
  next.splice(target, 0, item);
  return renumber(next);
}

export const orderedIds = (list: readonly Orderable[]): string[] => list.map((n) => n.id);
