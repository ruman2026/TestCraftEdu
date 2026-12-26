import { type NextRequest } from 'next/server';
import { startAttemptInput } from '@/dto/exam/attempt';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { startAttempt } from '@/lib/exams/attempt';
import { generalLimited, readBody, reply } from '@/lib/exams/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/attempts (PRD G.7.1 step 1, D.10 "Start attempt"): start the student's attempt of one of their own exams, or
// resume the one already open. The response is the attempt id only; the questions come from GET /api/attempts/{id}.
export async function POST(req: NextRequest) {
  const body = await readBody(req, 512);
  if (!body.ok) return body.res;
  const input = startAttemptInput.safeParse(body.json);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const ua = req.headers.get('user-agent')?.slice(0, 80) ?? null; // coarse client info only (D.6)
  const out = await startAttempt(getPrisma(), user, input.data, ua ? coarseAgent(ua) : null);
  if (out.status === 200) return reply(200, out.body);
  // PLAN_LIMIT carries the OV-12 body (feature, the plan's number, today's use); every other refusal is just its code.
  if (out.code === 'PLAN_LIMIT') return reply(409, out.body);
  // The silent premium fair-use cap is a plain 429 (no number, no plan): retry tomorrow, not "after an hour".
  if (out.code === 'RATE_LIMITED')
    return reply(429, { code: 'RATE_LIMITED' }, { 'Retry-After': '3600' });
  return reply(out.status, { code: out.code });
}

/** "Chrome/Android" style family: never the full user agent string. */
function coarseAgent(ua: string): string {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Other';
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : 'Other';
  return `${browser}/${os}`;
}
