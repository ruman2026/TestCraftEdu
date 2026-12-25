import { NextResponse } from 'next/server';
import { TokenBucketLimiter } from '../rate-limit';

// Shared bits of the private personal-study APIs (P2-S4): never cached, one rate bucket per signed-in student
// (PRD L.4 "Question/list/board pages (API)": 600/h), and nothing from a request or response is logged.

export const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };
export const reply = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...PRIVATE_HEADERS, ...extra } });

const personalLimiter = new TokenBucketLimiter(600, 60 * 60 * 1000, 5_000);

/** A ready 429 when the student is over the hourly limit, else null. */
export function rateLimited(userId: string): NextResponse | null {
  const r = personalLimiter.consume(userId);
  return r.allowed
    ? null
    : reply(429, { code: 'RATE_LIMITED' }, { 'Retry-After': String(r.retryAfterSeconds) });
}
