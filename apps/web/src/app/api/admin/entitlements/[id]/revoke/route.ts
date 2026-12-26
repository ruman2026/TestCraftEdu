import { type NextRequest } from 'next/server';
import { entitlementIdParam } from '@/dto/admin/payments';
import { getPrisma } from '@/lib/db';
import { guardedBody, json, param, respond } from '@/lib/payments/admin-http';
import { revokeEntitlement } from '@/lib/plans/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/admin/entitlements/[id]/revoke: revoke with a required reason (OV-33), audited.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardedBody('payment.review', req);
  if (!g.ok) return g.response;
  const p = await param(params, entitlementIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  return respond(await revokeEntitlement(getPrisma(), g.actor, p.id, g.body));
}
