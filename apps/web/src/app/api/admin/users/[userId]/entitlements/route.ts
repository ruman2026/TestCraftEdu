import { type NextRequest } from 'next/server';
import { userIdParam } from '@/dto/admin/payments';
import { getPrisma } from '@/lib/db';
import { guardedBody, json, param, respond } from '@/lib/payments/admin-http';
import { grantEntitlement } from '@/lib/plans/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/admin/users/[userId]/entitlements: manual grant (OV-33; PRD I.6 `source = ADMIN_GRANT`), reason required.
export async function POST(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const g = await guardedBody('payment.review', req);
  if (!g.ok) return g.response;
  const p = await param(params, userIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  return respond(await grantEntitlement(getPrisma(), g.actor, p.userId, g.body), 201);
}
