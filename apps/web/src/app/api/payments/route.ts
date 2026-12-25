import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { hashIp } from '@hsc/db';
import { IDEMPOTENCY_HEADER, submitPaymentInput } from '@/dto/plans/payments';
import { currentSession } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { readBody, reply } from '@/lib/exams/http';
import { submitPayment } from '@/lib/payments/submit';
import { TokenBucketLimiter } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/payments (PRD I.3, I.5; STU-16): a student submits a manual bKash Send Money payment for a plan. Same-origin
// only, 5 submissions per student per hour (L.4), never cached, and the body is never logged. The sender number,
// transaction id and amount are normalised and validated on the server; the client's checks are only a convenience.
const limiter = new TokenBucketLimiter(5, 60 * 60 * 1000, 5_000);
const keyHeader = z.uuid();

export async function POST(req: NextRequest) {
  const body = await readBody(req, 1_024);
  if (!body.ok) return body.res;
  const input = submitPaymentInput.safeParse(body.json);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });
  const rawKey = req.headers.get(IDEMPOTENCY_HEADER);
  const key = rawKey === null ? null : keyHeader.safeParse(rawKey);
  if (key && !key.success) return reply(400, { code: 'BAD_REQUEST' });

  const session = await currentSession();
  const user = session?.user ?? null;
  if (!user) return reply(401, { code: 'LOGIN_REQUIRED' });
  const limit = limiter.consume(user.id);
  if (!limit.allowed)
    return reply(429, { code: 'RATE_LIMITED' }, { 'Retry-After': String(limit.retryAfterSeconds) });

  const ip = clientIp(req.headers);
  const out = await submitPayment(getPrisma(), user, input.data, {
    idempotencyKey: key?.data ?? null,
    ipHash: ip ? hashIp(ip, getEnv().BETTER_AUTH_SECRET) : null,
  });
  if ('body' in out) return reply(out.status, out.body);
  return reply(
    out.status,
    'fields' in out ? { code: out.code, fields: out.fields } : { code: out.code },
  );
}
