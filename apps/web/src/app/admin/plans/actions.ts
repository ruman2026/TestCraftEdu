'use server';

import { revalidatePath } from 'next/cache';
import { getPrisma } from '@/lib/db';
import { actionActor } from '@/lib/payments/admin-actor';
import { createPlan, updatePlan } from '@/lib/plans/admin';

// ADM-18 server actions: create and edit a plan with its feature limits. Authorize first (`plan.manage`), then the
// service validates with Zod and authorizes again. A price change applies to new submissions only (PRD I.1).

export type PlanActionResponse = { ok: true; planId?: string } | { ok: false; code: string };

export async function savePlanAction(planId: string | null, input: unknown): Promise<PlanActionResponse> {
  const a = await actionActor('plan.manage', planId ? `/admin/plans/${planId}` : '/admin/plans');
  const prisma = getPrisma();
  if (planId === null) {
    // `create` and `limits` ride along in one body; the service takes the create schema without the flag.
    const { create: _create, ...body } = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
    const r = await createPlan(prisma, a, body);
    if (!r.ok) return { ok: false, code: r.code };
    revalidatePath('/admin/plans');
    return { ok: true, planId: r.planId };
  }
  const { create: _c, code: _code, audience: _aud, ...patch } = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const r = await updatePlan(prisma, a, planId, patch);
  if (!r.ok) return { ok: false, code: r.code };
  revalidatePath('/admin/plans');
  revalidatePath(`/admin/plans/${planId}`);
  return { ok: true };
}
