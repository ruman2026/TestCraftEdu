import { NextResponse, type NextRequest } from 'next/server';
import { parsePracticeQuery } from '@/dto/student/practice-session';
import { noteQuestionViews } from '@/lib/antibot/fair-use';
import { consumeListLimit } from '@/lib/antibot/limits';
import { currentSession } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { buildPracticeSession } from '@/lib/practice/session';
import { DEVICE_COOKIE, ipRangeScopeKey, verifyDeviceCookie } from '@/lib/reveal/guest-limits';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/practice/session?source=chapter|topic|paper&…[&seed=…] (PRD C.4, K.3, STU-02). Builds a practice session
// from its source; the order depends on the signed-in student's state, so the response is private and never cached.
// Public question DTOs only (no answer-bearing field; strict schema). Guests whose practice for today is used up get
// 429 GUEST_LIMIT_REACHED (OV-09).
const HEADERS = { 'Cache-Control': 'private, no-store' };
const reply = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...HEADERS, ...extra } });

// PRD L.4 "Question/list/board pages (API)": one shared set of buckets (lib/antibot/limits.ts) for every list-like route.

export async function GET(req: NextRequest) {
  const q = parsePracticeQuery(Object.fromEntries(req.nextUrl.searchParams));
  if (!q) return reply(400, { code: 'BAD_REQUEST' });

  const session = await currentSession();
  const user = session?.user ?? null;
  const secret = getEnv().BETTER_AUTH_SECRET;
  const ipScopeKey = ipRangeScopeKey(secret, clientIp(req.headers));
  const deviceId = user ? null : verifyDeviceCookie(secret, req.cookies.get(DEVICE_COOKIE)?.value);
  const limit = consumeListLimit({ userId: user?.id ?? null, deviceId, ipScopeKey });
  if (!limit.allowed)
    return reply(429, { code: 'RATE_LIMITED' }, { 'Retry-After': String(limit.retryAfterSeconds) });

  const outcome = await buildPracticeSession(getPrisma(), q.source, q.seed, {
    user,
    guestDeviceId: deviceId,
    ipScopeKey,
  });
  if (outcome.status === 200) {
    await noteQuestionViews(
      getPrisma(),
      user,
      outcome.body.items.map((i) => i.question.publicCode),
    );
    return reply(200, outcome.body);
  }
  return outcome.code === 'PLAN_LIMIT'
    ? reply(409, outcome.body)
    : reply(outcome.status, { code: outcome.code });
}
