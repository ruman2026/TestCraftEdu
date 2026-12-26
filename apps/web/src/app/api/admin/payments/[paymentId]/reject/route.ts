import { type NextRequest } from 'next/server';
import { paymentIdParam } from '@/dto/admin/payments';
import { getPrisma } from '@/lib/db';
import { rejectPayment } from '@/lib/payments/admin';
import { guardedBody, json, param, respond } from '@/lib/payments/admin-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/admin/payments/[paymentId]/reject: reject (OV-37): reason + note shown to the student (PRD I.4). Authorizes first (`payment.review`).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  const g = await guardedBody('payment.review', req);
  if (!g.ok) return g.response;
  const p = await param(params, paymentIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  return respond(await rejectPayment(getPrisma(), g.actor, p.paymentId, g.body));
}
