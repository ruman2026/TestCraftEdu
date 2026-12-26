import { type NextRequest } from 'next/server';
import { paymentListQuery } from '@/dto/admin/payments';
import { getPrisma } from '@/lib/db';
import { guard, json } from '@/lib/payments/admin-http';
import { listPayments } from '@/lib/payments/admin-queries';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/admin/payments (PRD I.4, J.9; ADM-15): the payment queue. `payment.review` (Admin, Super Admin); status, search,
// date range, keyset cursor. The sender number is masked here (PRD I.10).
export async function GET(req: NextRequest) {
  const g = await guard('payment.review', req);
  if (!g.ok) return g.response;
  const q = paymentListQuery.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) return json(400, { code: 'BAD_REQUEST' });
  const out = await listPayments(getPrisma(), g.actor.user, q.data);
  return 'body' in out ? json(200, out.body) : json(out.status, { code: out.code });
}
