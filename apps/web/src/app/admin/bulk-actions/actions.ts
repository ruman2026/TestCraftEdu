'use server';

import { revalidatePath } from 'next/cache';
import { guarded, revalidatePublicContent, staffActor } from '@/lib/admin/action-support';
import { getPrisma } from '@/lib/db';
import { runBulkAction, undoBulkAction, type BulkSkip } from '@/lib/questions/bulk';

// ADM-07 bulk bar + ADM-13 undo (PRD J.5). The service refuses the whole batch when any target is outside an editor's
// subjects; the action only authorizes, validates through the service's strict schema and revalidates after commit.

export type BulkResponse =
  | { ok: true; bulkActionId: string | null; changed: number; skipped: BulkSkip[] }
  | { ok: false; error: string };
export type UndoResponse =
  { ok: true; restored: number; skipped: BulkSkip[] } | { ok: false; error: string };

export async function bulkRunAction(raw: unknown): Promise<BulkResponse> {
  const actor = await staffActor('question.edit', '/admin/questions');
  const r = await guarded(() => runBulkAction(getPrisma(), actor, raw));
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath('/admin/questions');
  revalidatePath('/admin/bulk-actions');
  if (r.publicChanged) await revalidatePublicContent('bulk_action');
  return { ok: true, bulkActionId: r.bulkActionId, changed: r.changed, skipped: r.skipped };
}

export async function bulkUndoAction(raw: unknown): Promise<UndoResponse> {
  const actor = await staffActor('question.edit', '/admin/bulk-actions');
  const r = await guarded(() => undoBulkAction(getPrisma(), actor, raw));
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath('/admin/questions');
  revalidatePath('/admin/bulk-actions');
  if (r.publicChanged) await revalidatePublicContent('bulk_undo');
  return { ok: true, restored: r.restored, skipped: r.skipped };
}
