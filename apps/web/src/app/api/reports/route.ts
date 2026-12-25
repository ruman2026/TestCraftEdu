import { NextResponse, type NextRequest } from 'next/server';
import { reportInput } from '@/dto/student/reports';
import { currentSession } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import {
  DEVICE_COOKIE,
  DEVICE_COOKIE_MAX_AGE_S,
  ipRangeScopeKey,
  resolveGuestIdentity,
} from '@/lib/reveal/guest-limits';
import { guestFingerprintOf, submitReport } from '@/lib/reports/submit';
import { sameOrigin } from '@/lib/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const HEADERS = { 'Cache-Control': 'private, no-store' };
const reply = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...HEADERS, ...extra } });

/**
 * POST /api/reports (PRD C.8, L.4). Open to guests (throttled 3/h by device cookie and IP range) and signed-in
 * students (20/h). The body names the question by public code only. The comment is never logged. A guest without a valid
 * device cookie gets one, so the throttle and the merge of repeat reports have something to key on.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply(403, { code: 'BAD_ORIGIN' });
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return reply(400, { code: 'BAD_REQUEST' });
  }
  const input = reportInput.safeParse(raw);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });

  const session = await currentSession();
  const user = session?.user ?? null;
  const secret = getEnv().BETTER_AUTH_SECRET;
  const guest = user ? null : resolveGuestIdentity(secret, req.cookies.get(DEVICE_COOKIE)?.value);

  const outcome = await submitReport(getPrisma(), input.data, {
    user,
    guestFingerprint: guest ? guestFingerprintOf(secret, guest.deviceId) : null,
    ipScopeKey: ipRangeScopeKey(secret, clientIp(req.headers)),
  });

  const res =
    outcome.status === 200
      ? reply(200, outcome.body)
      : outcome.status === 429
        ? reply(
            429,
            { code: outcome.code, signedIn: outcome.signedIn },
            { 'Retry-After': String(outcome.retryAfterSeconds) },
          )
        : reply(outcome.status, { code: outcome.code });
  if (guest?.newCookieValue)
    res.cookies.set(DEVICE_COOKIE, guest.newCookieValue, {
      httpOnly: true,
      sameSite: 'lax',
      secure: getEnv().NODE_ENV === 'production',
      path: '/',
      maxAge: DEVICE_COOKIE_MAX_AGE_S,
    });
  return res;
}
