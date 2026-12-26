'use server';

import { revalidatePath } from 'next/cache';
import { guarded, revalidatePublicContent, staffActor } from '@/lib/admin/action-support';
import { getPrisma } from '@/lib/db';
import {
  bulkCreateExamSources,
  previewBulkExamSources,
  type PlannedSource,
} from '@/lib/questions/exam-source-admin';
import {
  createExamSource,
  setExamSourceStatus,
  updateExamSource,
} from '@/lib/questions/exam-sources';

// ADM-11 / OV-28 (PRD J.2). Content Admin / Super Admin only (`academic.manage`).

export type SourcePreviewResponse =
  | { ok: true; rows: PlannedSource[]; toCreate: number; existing: number }
  | { ok: false; error: string };
export type SourceCreateResponse =
  { ok: true; created: number; skipped: PlannedSource[] } | { ok: false; error: string };

export async function previewSourcesAction(raw: unknown): Promise<SourcePreviewResponse> {
  const actor = await staffActor('academic.manage', '/admin/exam-sources');
  const r = await guarded(() => previewBulkExamSources(getPrisma(), actor, raw));
  return r.ok ? { ok: true, ...r.plan } : { ok: false, error: r.error };
}

export async function createSourcesAction(raw: unknown): Promise<SourceCreateResponse> {
  const actor = await staffActor('academic.manage', '/admin/exam-sources');
  const r = await guarded(() => bulkCreateExamSources(getPrisma(), actor, raw));
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath('/admin/exam-sources');
  revalidatePath('/admin');
  return { ok: true, created: r.created, skipped: r.skipped };
}

export type SourceSaveResponse = { ok: true } | { ok: false; error: string };

/** One paper (OV-28 is the bulk path). Board kinds are refused a set code by the service and by `board_paper_no_set`. */
export async function createSourceAction(raw: unknown): Promise<SourceSaveResponse> {
  const actor = await staffActor('academic.manage', '/admin/exam-sources');
  const r = await guarded(() => createExamSource(getPrisma(), actor, raw));
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath('/admin/exam-sources');
  revalidatePath('/admin');
  return { ok: true };
}

/** Session, date, expected count and citation. The identity columns are frozen once appearances exist. */
export async function updateSourceAction(raw: unknown): Promise<SourceSaveResponse> {
  const actor = await staffActor('academic.manage', '/admin/exam-sources');
  const r = await guarded(() => updateExamSource(getPrisma(), actor, raw));
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath('/admin/exam-sources');
  revalidatePath('/admin');
  // The public board paper page shows the expected question count: its cached copy is now stale.
  await revalidatePublicContent('exam_source_updated');
  return { ok: true };
}

export async function setSourceStatusAction(
  raw: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const actor = await staffActor('academic.manage', '/admin/exam-sources');
  const r = await guarded(() => setExamSourceStatus(getPrisma(), actor, raw));
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath('/admin/exam-sources');
  // An archived source stops counting in every question's search row, and public board pages list active sources only.
  await revalidatePublicContent('exam_source_status');
  return { ok: true };
}
