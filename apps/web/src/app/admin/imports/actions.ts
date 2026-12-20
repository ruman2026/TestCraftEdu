'use server';

import { revalidatePath } from 'next/cache';
import type {
  ImportDecisionValues,
  ImportRowDetailDTO,
  ImportWizardStateDTO,
  RollbackPreviewDTO,
} from '@/dto/admin/imports';
import {
  batchIdInput,
  decisionInput,
  rollbackConfirmInput,
  rollbackPreviewSchema,
  rowDetailSchema,
  rowInput,
  wizardStateSchema,
} from '@/dto/admin/imports.schema';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { beginCommit, discardBatch, setDecision } from '@/lib/imports/batch';
import { enqueueWrite } from '@/lib/imports/enqueue';
import { loadBatchDTO, loadRowDetail, loadWizardState } from '@/lib/imports/loaders';
import { beginRollback, previewRollback } from '@/lib/imports/rollback';

// Every action authorizes first (Content Admin / Super Admin: `import.run`), then validates its input with Zod,
// then calls the same service functions the tests exercise. Responses pass a `.strict()` schema.

export type ImportActionResult<T = Record<never, never>> =
  ({ ok: true } & T) | { ok: false; error: string };

const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

async function user() {
  return (await requirePageAccess('import.run', { nextPath: '/admin/imports' })).user;
}

export async function pollImportAction(
  batchId: string,
): Promise<ImportActionResult<{ state: ImportWizardStateDTO }>> {
  await user();
  const input = batchIdInput.safeParse({ batchId });
  if (!input.success) return bad('invalid');
  const state = await loadWizardState(getPrisma(), input.data.batchId);
  if (!state) return bad('not_found');
  return { ok: true, state: wizardStateSchema.parse(state) };
}

export async function loadImportRowAction(
  batchId: string,
  rowId: string,
): Promise<ImportActionResult<{ row: ImportRowDetailDTO }>> {
  await user();
  const input = rowInput.safeParse({ batchId, rowId });
  if (!input.success) return bad('invalid');
  const row = await loadRowDetail(getPrisma(), input.data.batchId, input.data.rowId);
  if (!row) return bad('not_found');
  return { ok: true, row: rowDetailSchema.parse(row) };
}

export async function decideImportRowAction(
  batchId: string,
  rowId: string,
  values: ImportDecisionValues,
): Promise<ImportActionResult> {
  const u = await user();
  const input = decisionInput.safeParse({ batchId, rowId, ...values });
  if (!input.success) return bad('invalid');
  const prisma = getPrisma();
  const row = await prisma.importRow.findFirst({
    where: { id: input.data.rowId, batchId: input.data.batchId },
    select: { rowIndex: true },
  });
  if (!row) return bad('not_found');
  const r = await setDecision(prisma, u, {
    batchId: input.data.batchId,
    rowIndex: row.rowIndex,
    decision: input.data.decision,
    reason: input.data.reason,
  });
  return r.ok ? { ok: true } : bad(r.error);
}

export async function commitImportAction(batchId: string): Promise<ImportActionResult> {
  const u = await user();
  const input = batchIdInput.safeParse({ batchId });
  if (!input.success) return bad('invalid');
  const prisma = getPrisma();
  const r = await beginCommit(prisma, u, input.data.batchId);
  if (!r.ok) return bad(r.error);
  await enqueueWrite({ kind: 'commit', batchId: input.data.batchId, requestedById: u.id });
  revalidatePath('/admin/imports');
  return { ok: true };
}

export async function discardImportAction(batchId: string): Promise<ImportActionResult> {
  const u = await user();
  const input = batchIdInput.safeParse({ batchId });
  if (!input.success) return bad('invalid');
  const r = await discardBatch(getPrisma(), u, input.data.batchId);
  if (r.ok) revalidatePath('/admin/imports');
  return r.ok ? { ok: true } : bad(r.error);
}

export async function rollbackPreviewAction(
  batchId: string,
): Promise<ImportActionResult<{ preview: RollbackPreviewDTO }>> {
  const u = await user();
  const input = batchIdInput.safeParse({ batchId });
  if (!input.success) return bad('invalid');
  const r = await previewRollback(getPrisma(), u, input.data.batchId);
  if (!r.ok) return bad(r.error);
  const p = r.preview;
  const untouched = p.items.filter((i) =>
    ['NOTHING', 'LINKS_KEPT', 'VERSION_KEPT'].includes(i.outcome),
  ).length;
  return {
    ok: true,
    preview: rollbackPreviewSchema.parse({
      deleteCount: p.deleted,
      archiveCount: p.archived,
      versionCount: p.versionsDeleted,
      untouchedCount: untouched,
    }),
  };
}

/** The typed file name is checked here too: the button being disabled in the browser is only a courtesy. */
export async function rollbackConfirmAction(
  batchId: string,
  typedName: string,
): Promise<ImportActionResult> {
  const u = await user();
  const input = rollbackConfirmInput.safeParse({ batchId, typedName });
  if (!input.success) return bad('invalid');
  const prisma = getPrisma();
  const b = await loadBatchDTO(prisma, input.data.batchId);
  if (!b) return bad('not_found');
  if (input.data.typedName.trim() !== b.fileName) return bad('name_mismatch');
  const r = await beginRollback(prisma, u, input.data.batchId);
  if (!r.ok) return bad(r.error);
  await enqueueWrite({ kind: 'rollback', batchId: input.data.batchId, requestedById: u.id });
  return { ok: true };
}

/** Rollback runs in the worker; the report polls this until the batch says ROLLED_BACK. */
export async function importStatusAction(
  batchId: string,
): Promise<ImportActionResult<{ status: string }>> {
  await user();
  const input = batchIdInput.safeParse({ batchId });
  if (!input.success) return bad('invalid');
  const b = await loadBatchDTO(getPrisma(), input.data.batchId);
  return b ? { ok: true, status: b.status } : bad('not_found');
}
