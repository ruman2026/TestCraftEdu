'use server';

import { hashIp } from '@hsc/db';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import type {
  ActionResult,
  ArchiveImpactDTO,
  NodeFormValues,
  NodeKind,
  NodeStatus,
} from '@/dto/admin/academic';
import {
  createNode,
  nodeImpact,
  renameNode,
  reorderNodes,
  setNodeStatus,
  updateNode,
  type AcademicActor,
} from '@/lib/academic/service';
import { requirePageAccess } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';

// Server actions are public POST endpoints. Each one authorizes first (guest -> /login, wrong role -> 403),
// then hands untrusted input to a service function that validates it with Zod (PRD L.10, CLAUDE.md).
async function actor(): Promise<AcademicActor> {
  const { user } = await requirePageAccess('academic.manage', { nextPath: '/admin/academic' });
  const ip = clientIp(await headers());
  return { user, ipHash: ip ? hashIp(ip, getEnv().AUDIT_IP_HASH_SECRET) : null };
}

const PATH = '/admin/academic';
const done = (r: ActionResult): ActionResult => {
  if (r.ok) revalidatePath(PATH);
  return r;
};

export async function createNodeAction(
  parentId: string | null,
  kind: NodeKind,
  values: NodeFormValues,
): Promise<ActionResult> {
  const r = done(await createNode(getPrisma(), await actor(), { parentId, kind, values }));
  if (r.ok && kind === 'chapter') revalidatePath('/hsc', 'layout');
  return r;
}

export async function updateNodeAction(
  id: string,
  kind: NodeKind,
  values: NodeFormValues,
): Promise<ActionResult> {
  const r = done(await updateNode(getPrisma(), await actor(), { id, kind, values }));
  // A chapter's free-preview percent changes what its public page shows (P2-S10a): refresh the ISR pages under /hsc.
  if (r.ok && kind === 'chapter') revalidatePath('/hsc', 'layout');
  return r;
}

export async function renameNodeAction(
  id: string,
  kind: NodeKind,
  nameBn: string,
  nameEn: string,
): Promise<ActionResult> {
  return done(await renameNode(getPrisma(), await actor(), { id, kind, nameBn, nameEn }));
}

export async function setNodeStatusAction(
  id: string,
  kind: NodeKind,
  status: NodeStatus,
): Promise<ActionResult> {
  return done(await setNodeStatus(getPrisma(), await actor(), { id, kind, status }));
}

export async function reorderNodesAction(
  parentId: string | null,
  kind: NodeKind,
  orderedIds: string[],
): Promise<ActionResult> {
  return done(await reorderNodes(getPrisma(), await actor(), { parentId, kind, orderedIds }));
}

export async function nodeImpactAction(id: string, kind: NodeKind): Promise<ArchiveImpactDTO> {
  return nodeImpact(getPrisma(), await actor(), { id, kind });
}
