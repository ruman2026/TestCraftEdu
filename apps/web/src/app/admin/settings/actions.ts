'use server';

import { revalidatePath } from 'next/cache';
import { getPrisma } from '@/lib/db';
import { actionActor } from '@/lib/payments/admin-actor';
import { previewSettingChange, updateSetting } from '@/lib/settings/service';
import type { SettingPreviewDTO } from '@/dto/admin/settings';

// ADM-25 server actions (OV-29). Super Admin only (`settings.manage`): authorize first, then the service validates the
// value against the registry's type and bounds, re-reads the actor's role in its transaction, and audit-logs the change.

const PATH = '/admin/settings';

export type PreviewResponse =
  { ok: true; preview: SettingPreviewDTO } | { ok: false; code: string };
export type SaveResponse = { ok: true } | { ok: false; code: string };

export async function previewSettingAction(input: unknown): Promise<PreviewResponse> {
  const a = await actionActor('settings.manage', PATH);
  const r = await previewSettingChange(getPrisma(), a, input);
  return r.ok ? { ok: true, preview: r.preview } : { ok: false, code: r.code };
}

const changes = (input: unknown, key: string): boolean =>
  typeof input === 'object' && input !== null && 'key' in input && input.key === key;

export async function saveSettingAction(input: unknown): Promise<SaveResponse> {
  const a = await actionActor('settings.manage', PATH);
  const r = await updateSetting(getPrisma(), a, input);
  if (!r.ok) return { ok: false, code: r.code };
  revalidatePath(PATH);
  // The free-preview default decides how much of every chapter without its own percent the public pages show (P2-S10a).
  if (changes(input, 'defaultFreeChapterPreviewPercent')) revalidatePath('/hsc', 'layout');
  return { ok: true };
}
