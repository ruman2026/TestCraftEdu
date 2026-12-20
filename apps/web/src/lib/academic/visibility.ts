import type { NodeStatus } from '@/dto/admin/academic';

const RANK: Record<NodeStatus, number> = { ACTIVE: 0, HIDDEN: 1, ARCHIVED: 2 };

/**
 * No cascading status writes (founder decision Q5): a node's effective visibility is computed from
 * its own status and its ancestors'. `chain` is the node's status followed by each ancestor's.
 * The most restrictive wins, so un-archiving a parent restores the subtree untouched.
 */
export function effectiveStatus(chain: readonly NodeStatus[]): NodeStatus {
  return chain.reduce<NodeStatus>((worst, s) => (RANK[s] > RANK[worst] ? s : worst), 'ACTIVE');
}

/** Only ACTIVE nodes with an all-ACTIVE ancestor chain show to students (PRD D.2, C.2). */
export const isVisibleToStudents = (chain: readonly NodeStatus[]): boolean =>
  effectiveStatus(chain) === 'ACTIVE';
