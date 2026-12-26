'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import { actionActor } from '@/lib/payments/admin-actor';
import { createPlan, updatePlan } from '@/lib/plans/admin';

// ADM-18 server actions: create and edit a plan with its feature limits. Authorize first (`plan.manage`), then the
// service validates with Zod and authorizes again. A price change applies to new submissions only (PRD I.1).

export type PlanActionResponse = { ok: true; planId?: string } | { ok: false; code: string };

/** The body without the listed keys (the editor sends `create`, `code` and `audience` for both modes). */
function without(input: unknown, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = input && typeof input === 'object' ? { ...input } : {};
  for (const k of keys) delete out[k];
  return out;
}

export async function savePlanAction(
  planId: string | null,
  input: unknown,
): Promise<PlanActionResponse> {
  const a = await actionActor('plan.manage', planId ? `/admin/plans/${planId}` : '/admin/plans');
  if (planId !== null && !z.uuid().safeParse(planId).success)
    return { ok: false, code: 'NOT_FOUND' };
  const prisma = getPrisma();
  if (planId === null) {
    const r = await createPlan(prisma, a, without(input, ['create']));
    if (!r.ok) return { ok: false, code: r.code };
    revalidatePath('/admin/plans');
    return { ok: true, planId: r.planId };
  }
  // A plan's code and audience never change after creation.
  const r = await updatePlan(prisma, a, planId, without(input, ['create', 'code', 'audience']));
  if (!r.ok) return { ok: false, code: r.code };
  revalidatePath('/admin/plans');
  revalidatePath(`/admin/plans/${planId}`);
  return { ok: true };
}
