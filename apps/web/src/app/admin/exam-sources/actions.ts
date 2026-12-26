'use server';

import { revalidatePath } from 'next/cache';
import { guarded, staffActor } from '@/lib/admin/action-support';
import { getPrisma } from '@/lib/db';
import {
  bulkCreateExamSources,
  previewBulkExamSources,
  type PlannedSource,
} from '@/lib/questions/exam-source-admin';
import { setExamSourceStatus } from '@/lib/questions/exam-sources';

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

export async function setSourceStatusAction(
  raw: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const actor = await staffActor('academic.manage', '/admin/exam-sources');
  const r = await guarded(() => setExamSourceStatus(getPrisma(), actor, raw));
  if (!r.ok) return { ok: false, error: r.error };
  revalidatePath('/admin/exam-sources');
  return { ok: true };
}
