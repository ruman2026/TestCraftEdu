import { type NextRequest } from 'next/server';
import { accountIdParam } from '@/dto/admin/payments';
import { getPrisma } from '@/lib/db';
import { guardedBody, json, param, respond } from '@/lib/payments/admin-http';
import { updateAccount } from '@/lib/plans/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// PATCH /api/admin/payment-accounts/[id]: number, label, active flag (OV-41), audited.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardedBody('plan.manage', req);
  if (!g.ok) return g.response;
  const p = await param(params, accountIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  return respond(await updateAccount(getPrisma(), g.actor, p.id, g.body));
}
