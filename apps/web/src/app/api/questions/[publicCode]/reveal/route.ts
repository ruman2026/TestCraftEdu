import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { publicCodeInput } from '@/dto/public/questions';
import { noteQuestionViews } from '@/lib/antibot/fair-use';
import { throttleCostFor } from '@/lib/antibot/scraper';
import { currentSession } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { answerLimiter } from '@/lib/answer-limiter';
import {
  DEVICE_COOKIE,
  DEVICE_COOKIE_MAX_AGE_S,
  ipRangeScopeKey,
  resolveGuestIdentity,
} from '@/lib/reveal/guest-limits';
import { revealQuestion } from '@/lib/reveal/reveal';
import { sameOrigin } from '@/lib/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Never cached, never indexed: the response carries the answer (PRD K.7, L.2).
const HEADERS = { 'Cache-Control': 'private, no-store' };
const reply = (status: number, body: unknown) =>
  NextResponse.json(body, { status, headers: HEADERS });

/** PRD L.4: signed-in reveal / check share one 400 per hour bucket. Guests are bounded by the K.3 daily counters. */
const userLimiter = answerLimiter;

const bodyInput = z.object({}).strict();

/**
 * POST /api/questions/[publicCode]/reveal. PRD K.7 sketches GET; POST is used because the call counts against a
 * quota and may set the device cookie (a GET must be safe and cacheable). Logged: nothing from the body.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ publicCode: string }> }) {
  if (!sameOrigin(req)) return reply(403, { code: 'BAD_ORIGIN' });
  const params = publicCodeInput.safeParse(await ctx.params);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  const raw = await req.text();
  if (raw.length > 0) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return reply(400, { code: 'BAD_REQUEST' });
    }
    if (!bodyInput.safeParse(parsed).success) return reply(400, { code: 'BAD_REQUEST' });
  }

  const prisma = getPrisma();
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const r = userLimiter.consume(user.id, throttleCostFor(user.id));
    if (!r.allowed)
      return NextResponse.json(
        { code: 'RATE_LIMITED' },
        { status: 429, headers: { ...HEADERS, 'Retry-After': String(r.retryAfterSeconds) } },
      );
  }

  const secret = getEnv().BETTER_AUTH_SECRET;
  const guest = user ? null : resolveGuestIdentity(secret, req.cookies.get(DEVICE_COOKIE)?.value);
  // The code is noted before the lookup, so a client probing codes that do not exist is seen too (walk detector).
  await noteQuestionViews(prisma, user, [params.data.publicCode]);
  const outcome = await revealQuestion(prisma, params.data.publicCode, {
    user,
    guest,
    ipScopeKey: ipRangeScopeKey(secret, clientIp(req.headers)),
  });

  const res =
    outcome.status === 200
      ? reply(200, outcome.body)
      : outcome.code === 'PLAN_LIMIT'
        ? reply(403, outcome.body)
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
