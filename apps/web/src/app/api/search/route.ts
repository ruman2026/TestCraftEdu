import { NextResponse, type NextRequest } from 'next/server';
import { parseSearchParams } from '@/dto/public/search';
import { currentSession } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { TokenBucketLimiter, consumeAll } from '@/lib/rate-limit';
import {
  DEVICE_COOKIE,
  DEVICE_COOKIE_MAX_AGE_S,
  ipRangeScopeKey,
  resolveGuestIdentity,
} from '@/lib/reveal/guest-limits';
import { searchQuestions } from '@/lib/search/search';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/search (PRD C.5, K.6, L.3, L.4, L.8; PUB-13). Public question search: strict query, strict DTO, no answer
// field. Personal (my-status, totals for signed-in users) and rate-limited, so never cached. The query text is never
// logged.
const HEADERS = { 'Cache-Control': 'private, no-store' };
const reply = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...HEADERS, ...extra } });

// L.4 "Search": 300/h signed in, 30/h per guest device. A cookie-less client is a new device on every request, so a
// per-IP-range ceiling (generous: carriers share addresses, CGNAT) bounds it.
const HOUR = 60 * 60 * 1000;
const SEARCH_USER_PER_HOUR = 300;
const SEARCH_GUEST_PER_HOUR = 30;
const SEARCH_IP_RANGE_PER_HOUR = 600;
const userLimiter = new TokenBucketLimiter(SEARCH_USER_PER_HOUR, HOUR, 10_000);
const deviceLimiter = new TokenBucketLimiter(SEARCH_GUEST_PER_HOUR, HOUR, 20_000);
const ipLimiter = new TokenBucketLimiter(SEARCH_IP_RANGE_PER_HOUR, HOUR, 10_000);

export async function GET(req: NextRequest) {
  const params = parseSearchParams(Object.fromEntries(req.nextUrl.searchParams));
  // Repeated keys collapse in fromEntries; refuse them explicitly (one search, one URL).
  if (
    !params ||
    new Set(req.nextUrl.searchParams.keys()).size !== [...req.nextUrl.searchParams.keys()].length
  )
    return reply(400, { code: 'BAD_REQUEST' });

  const session = await currentSession();
  const user = session?.user ?? null;
  const secret = getEnv().BETTER_AUTH_SECRET;
  const guest = user ? null : resolveGuestIdentity(secret, req.cookies.get(DEVICE_COOKIE)?.value);
  const limit = consumeAll(
    user
      ? [{ limiter: userLimiter, key: user.id }]
      : [
          { limiter: ipLimiter, key: ipRangeScopeKey(secret, clientIp(req.headers)) },
          { limiter: deviceLimiter, key: guest?.deviceId ?? 'none' },
        ],
  );
  const withCookie = (res: NextResponse) => {
    if (guest?.newCookieValue)
      res.cookies.set(DEVICE_COOKIE, guest.newCookieValue, {
        httpOnly: true,
        sameSite: 'lax',
        secure: getEnv().NODE_ENV === 'production',
        path: '/',
        maxAge: DEVICE_COOKIE_MAX_AGE_S,
      });
    return res;
  };
  if (!limit.allowed)
    return withCookie(
      reply(429, { code: 'RATE_LIMITED' }, { 'Retry-After': String(limit.retryAfterSeconds) }),
    );

  const outcome = await searchQuestions(getPrisma(), params, user);
  return withCookie(
    outcome.status === 200
      ? reply(200, outcome.body)
      : reply(outcome.status, { code: outcome.code }),
  );
}
