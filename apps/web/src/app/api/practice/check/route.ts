import { NextResponse, type NextRequest } from 'next/server';
import { practiceCheckInput } from '@/dto/student/practice-check';
import { answerLimiter } from '@/lib/answer-limiter';
import { noteQuestionViews } from '@/lib/antibot/fair-use';
import { throttleCostFor } from '@/lib/antibot/scraper';
import { currentSession } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { checkPracticeAnswer } from '@/lib/practice/check';
import {
  DEVICE_COOKIE,
  DEVICE_COOKIE_MAX_AGE_S,
  ipRangeScopeKey,
  resolveGuestIdentity,
} from '@/lib/reveal/guest-limits';
import { sameOrigin } from '@/lib/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/practice/check (PRD C.4, K.3, K.7, L.2, L.4). Records the answer (signed in) or counts it against the
// guest budget, then returns the key and explanation for that one question. Never cached; nothing from the request
// or response body is logged (L.2).
const HEADERS = { 'Cache-Control': 'private, no-store' };
const reply = (status: number, body: unknown) =>
  NextResponse.json(body, { status, headers: HEADERS });

const MAX_BODY = 512;

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply(403, { code: 'BAD_ORIGIN' });
  const raw = await req.text();
  if (raw.length === 0 || raw.length > MAX_BODY) return reply(400, { code: 'BAD_REQUEST' });
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return reply(400, { code: 'BAD_REQUEST' });
  }
  const input = practiceCheckInput.safeParse(parsed);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });

  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const r = answerLimiter.consume(user.id, throttleCostFor(user.id));
    if (!r.allowed)
      return NextResponse.json(
        { code: 'RATE_LIMITED' },
        { status: 429, headers: { ...HEADERS, 'Retry-After': String(r.retryAfterSeconds) } },
      );
  }

  const secret = getEnv().BETTER_AUTH_SECRET;
  const guest = user ? null : resolveGuestIdentity(secret, req.cookies.get(DEVICE_COOKIE)?.value);
  // The code is noted before the lookup, so a client probing codes that do not exist is seen too (walk detector).
  await noteQuestionViews(getPrisma(), user, [input.data.publicCode]);
  const outcome = await checkPracticeAnswer(getPrisma(), input.data, {
    user,
    guest,
    ipScopeKey: ipRangeScopeKey(secret, clientIp(req.headers)),
  });

  const res =
    outcome.status === 200
      ? reply(200, outcome.body)
      : outcome.code === 'PLAN_LIMIT'
        ? reply(409, outcome.body)
        : reply(outcome.status, { code: outcome.code });
  if (guest?.newCookieValue && (outcome.status === 200 || outcome.status === 429))
    res.cookies.set(DEVICE_COOKIE, guest.newCookieValue, {
      httpOnly: true,
      sameSite: 'lax',
      secure: getEnv().NODE_ENV === 'production',
      path: '/',
      maxAge: DEVICE_COOKIE_MAX_AGE_S,
    });
  return res;
}
