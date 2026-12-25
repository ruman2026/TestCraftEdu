import { type NextRequest } from 'next/server';
import { getPrisma } from '@/lib/db';
import { currentSession } from '@/lib/auth/guards';
import { getAuth } from '@/lib/auth/instance';
import { getAuthGuard } from '@/lib/auth/guard-instance';
import { reply } from '@/lib/exams/http';
import { sameOrigin } from '@/lib/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/me/verification/resend (OV-13, PRD I.3): a new verification link to the signed-in student's own address,
// at most 3 an hour per account (the same limit as the verify-email page). JSON, not a redirect, so the sheet that asked
// can say "ইমেইল পাঠানো হয়েছে" without leaving the checkout.
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply(403, { code: 'BAD_ORIGIN' });
  const session = await currentSession();
  if (!session) return reply(401, { code: 'LOGIN_REQUIRED' });
  const me = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { email: true, emailVerified: true },
  });
  if (!me) return reply(401, { code: 'LOGIN_REQUIRED' });
  if (me.emailVerified) return reply(200, { sent: false, verified: true });
  const limited = getAuthGuard().limit('verify', req.headers, me.email);
  if (!limited.allowed) return reply(429, { code: 'RATE_LIMITED' });
  try {
    await getAuth().api.sendVerificationEmail({
      headers: req.headers,
      body: { email: me.email, callbackURL: '/verify-email?status=ok' },
    });
  } catch {
    return reply(502, { code: 'SEND_FAILED' });
  }
  return reply(200, { sent: true, verified: false });
}
