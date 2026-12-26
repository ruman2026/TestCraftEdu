import { type NextRequest } from 'next/server';
import { getPrisma } from '@/lib/db';
import { guard, guardedBody, json, respond } from '@/lib/payments/admin-http';
import { createAccount, listAccounts } from '@/lib/plans/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET/POST /api/admin/payment-accounts (PRD I.3, J.9; ADM-19, OV-41). `plan.manage`; every change is audited.
export async function GET(req: NextRequest) {
  const g = await guard('plan.manage', req);
  if (!g.ok) return g.response;
  const out = await listAccounts(getPrisma(), g.actor);
  return out.ok ? json(200, out.body) : json(out.status, { code: out.code });
}

export async function POST(req: NextRequest) {
  const g = await guardedBody('plan.manage', req);
  if (!g.ok) return g.response;
  return respond(await createAccount(getPrisma(), g.actor, g.body), 201);
}
