import { type NextRequest } from 'next/server';
import { paymentIdParam } from '@/dto/admin/payments';
import { getPrisma } from '@/lib/db';
import { editPendingPayment } from '@/lib/payments/admin';
import { guard, guardedBody, json, param, respond } from '@/lib/payments/admin-http';
import { getPaymentDetail } from '@/lib/payments/admin-queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Ctx = { params: Promise<{ paymentId: string }> };

// GET: the payment with its audit history, user, plan and receiving account (ADM-16; the full sender number lives only here).
export async function GET(req: NextRequest, { params }: Ctx) {
  const g = await guard('payment.review', req);
  if (!g.ok) return g.response;
  const p = await param(params, paymentIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  const out = await getPaymentDetail(getPrisma(), g.actor.user, p.paymentId);
  return 'body' in out ? json(200, out.body) : json(out.status, { code: out.code });
}

// PATCH: edit a PENDING payment's plan or claimed amount (OV-38), audited with before/after.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const g = await guardedBody('payment.review', req);
  if (!g.ok) return g.response;
  const p = await param(params, paymentIdParam);
  if (!p) return json(404, { code: 'NOT_FOUND' });
  return respond(await editPendingPayment(getPrisma(), g.actor, p.paymentId, g.body));
}
