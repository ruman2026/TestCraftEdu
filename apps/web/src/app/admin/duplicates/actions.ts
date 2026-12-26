'use server';

import { revalidatePath } from 'next/cache';
import { guarded, revalidatePublicContent, staffActor } from '@/lib/admin/action-support';
import { getPrisma } from '@/lib/db';
import { resolveDuplicatePair } from '@/lib/questions/duplicates';

// ADM-12 decisions (PRD J.7): Same (merge, Content Admin) / Variant / Different. The service enforces the rights and
// the merge safety rules; this action authorizes, calls it and revalidates after the commit.

export type DuplicateResponse =
  | {
      ok: true;
      decision: 'MERGE' | 'VARIANT' | 'DISMISS';
      survivorCode?: string;
      loserCode?: string;
    }
  | { ok: false; error: string; references?: number };

export async function resolveDuplicateAction(raw: unknown): Promise<DuplicateResponse> {
  const actor = await staffActor('question.edit', '/admin/duplicates');
  const r = await guarded(() => resolveDuplicatePair(getPrisma(), actor, raw));
  if (!r.ok)
    return {
      ok: false,
      error: r.error,
      ...('references' in r && r.references !== undefined ? { references: r.references } : {}),
    };
  revalidatePath('/admin/duplicates');
  revalidatePath('/admin/questions');
  if (r.publicChanged) await revalidatePublicContent('duplicate_resolved');
  return {
    ok: true,
    decision: r.decision,
    ...(r.survivorCode ? { survivorCode: r.survivorCode } : {}),
    ...(r.loserCode ? { loserCode: r.loserCode } : {}),
  };
}
