import { type NextRequest } from 'next/server';
import { getPrisma } from '@/lib/db';
import { guard, guardedBody, json, respond } from '@/lib/payments/admin-http';
import { createPlan, listPlans } from '@/lib/plans/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/admin/plans, POST /api/admin/plans (PRD I.1; ADM-17). `plan.manage` (Admin, Super Admin).
export async function GET(req: NextRequest) {
  const g = await guard('plan.manage', req);
  if (!g.ok) return g.response;
  const out = await listPlans(getPrisma(), g.actor);
  return out.ok ? json(200, out.body) : json(out.status, { code: out.code });
}

export async function POST(req: NextRequest) {
  const g = await guardedBody('plan.manage', req, 8_192);
  if (!g.ok) return g.response;
  return respond(await createPlan(getPrisma(), g.actor, g.body), 201);
}
