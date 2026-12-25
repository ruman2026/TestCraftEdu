import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { TokenBucketLimiter } from '../rate-limit';
import { sameOrigin } from '../same-origin';

// Shared bits of the exam APIs (PRD G.9, L.2, L.4): never cached, nothing from a body is logged, write endpoints are
// same-origin only, and saves are limited per attempt.

export const EXAM_HEADERS = { 'Cache-Control': 'private, no-store' };
export const reply = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...EXAM_HEADERS, ...extra } });

export const DEVICE_HEADER = 'x-device-id';
const deviceId = z.string().min(8).max(64);
/** The device id of a GET (a header, so it never lands in a URL or an access log); null when missing or malformed. */
export function deviceFrom(req: NextRequest): string | null {
  const p = deviceId.safeParse(req.headers.get(DEVICE_HEADER));
  return p.success ? p.data : null;
}

export const attemptIdParam = z.object({ attemptId: z.uuid() }).strict();

/** Read a small JSON body: refuses cross-origin posts, oversize and malformed bodies (a ready response). */
export async function readBody(
  req: NextRequest,
  maxBytes: number,
): Promise<{ ok: true; json: unknown } | { ok: false; res: NextResponse }> {
  if (!sameOrigin(req)) return { ok: false, res: reply(403, { code: 'BAD_ORIGIN' }) };
  const raw = await req.text();
  if (raw.length === 0 || raw.length > maxBytes)
    return { ok: false, res: reply(400, { code: 'BAD_REQUEST' }) };
  try {
    return { ok: true, json: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, res: reply(400, { code: 'BAD_REQUEST' }) };
  }
}

/** L.4: 1,200 save requests per attempt per hour (one bucket per attempt id, bounded LRU). */
const saveLimiter = new TokenBucketLimiter(1_200, 60 * 60 * 1000, 5_000);
export function saveLimited(attemptId: string): NextResponse | null {
  const r = saveLimiter.consume(attemptId);
  return r.allowed
    ? null
    : reply(429, { code: 'RATE_LIMITED' }, { 'Retry-After': String(r.retryAfterSeconds) });
}

/** Light per-student limit for the non-save endpoints (same 600/h bucket the personal APIs use). */
const generalLimiter = new TokenBucketLimiter(600, 60 * 60 * 1000, 5_000);
export function generalLimited(userId: string): NextResponse | null {
  const r = generalLimiter.consume(userId);
  return r.allowed
    ? null
    : reply(429, { code: 'RATE_LIMITED' }, { 'Retry-After': String(r.retryAfterSeconds) });
}
