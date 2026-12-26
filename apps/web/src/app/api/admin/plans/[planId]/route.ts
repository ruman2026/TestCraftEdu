import { type NextRequest } from 'next/server';
import { planIdParam } from '@/dto/admin/payments';
import { getPrisma } from '@/lib/db';
import { guard, guardedBody, json, param, respond } from '@/lib/payments/admin-http';
import { getPlan, updatePlan } from '@/lib/plans/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Ctx = { params: Promise<{ planId: string }> };

// GET/PATCH /api/admin/plans/[planId] (ADM-18): price, term, status, rank and the PlanFeatureLimit rows. A price change
// applies to NEW submissions only; `Payment.priceBdtSnapshot` is never rewritten (PRD I.1).
export async function GET(req: NextRequest, { params }: Ctx) {
  const g = await guard('plan.manage', req);
  if (!g.ok) return g.response;
  const p = await param(params, planIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  const out = await getPlan(getPrisma(), g.actor, p.planId);
  return out.ok ? json(200, out.body) : json(out.status, { code: out.code });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const g = await guardedBody('plan.manage', req, 8_192);
  if (!g.ok) return g.response;
  const p = await param(params, planIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  return respond(await updatePlan(getPrisma(), g.actor, p.planId, g.body));
}
