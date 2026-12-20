import { clientIp, ipRangeKey } from '../client-ip';
import { consumeAll, TokenBucketLimiter } from '../rate-limit';

const MIN = 60_000;
const BODY_LIMIT_BYTES = 4096;

export type AuthGroup = 'signin' | 'reset' | 'verify';
type Group = AuthGroup;

/** Better Auth paths (relative to /api/auth) that are rate limited, and their group. */
const GROUPS: Record<string, Group> = {
  '/sign-in/email': 'signin',
  '/sign-in/social': 'signin',
  '/sign-up/email': 'signin',
  '/request-password-reset': 'reset',
  '/reset-password': 'reset',
  '/send-verification-email': 'verify',
};

export interface AuthGuardOptions {
  now?: () => number;
}

/**
 * PRD L.4 "Auth (sign-in, reset): 10 / 15 min per account and per IP range" and C.1 "resend
 * verification: 3 per hour". Runs in front of Better Auth's own handler (its built-in limiter is
 * off): identity is the account (email) and the /24 or /56 range, never the raw IP.
 * Returns a 429 Response, or null to let the request through.
 */
export function createAuthGuard(opts: AuthGuardOptions = {}) {
  const now = opts.now ?? Date.now;
  const limiters = {
    signinIp: new TokenBucketLimiter(10, 15 * MIN, 10_000, now),
    signinAcct: new TokenBucketLimiter(10, 15 * MIN, 10_000, now),
    resetIp: new TokenBucketLimiter(10, 15 * MIN, 10_000, now),
    resetAcct: new TokenBucketLimiter(10, 15 * MIN, 10_000, now),
    verifyIp: new TokenBucketLimiter(10, 15 * MIN, 10_000, now),
    verifyAcct: new TokenBucketLimiter(3, 60 * MIN, 10_000, now),
  } as const;

  async function emailOf(req: Request): Promise<string | null> {
    if (req.method !== 'POST') return null;
    if (!(req.headers.get('content-type') ?? '').includes('application/json')) return null;
    const len = Number(req.headers.get('content-length') ?? '0');
    if (len > BODY_LIMIT_BYTES) return null;
    try {
      const body: unknown = await req.clone().json();
      const email = (body as { email?: unknown } | null)?.email;
      return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : null;
    } catch {
      return null;
    }
  }

  /** Same buckets for server actions, which call `auth.api` directly and so skip the HTTP handler. */
  function limit(
    group: Group,
    headers: Headers,
    email: string | null,
  ): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
    const ip = clientIp(headers);
    const entries: { limiter: TokenBucketLimiter; key: string }[] = [];
    if (ip) entries.push({ limiter: limiters[`${group}Ip`], key: ipRangeKey(ip) });
    if (email)
      entries.push({
        limiter: limiters[`${group}Acct`],
        key: email.trim().toLowerCase().slice(0, 254),
      });
    if (entries.length === 0) return { allowed: true };
    const r = consumeAll(entries);
    return r.allowed
      ? { allowed: true }
      : { allowed: false, retryAfterSeconds: r.retryAfterSeconds };
  }

  async function guard(req: Request): Promise<Response | null> {
    if (req.method !== 'POST') return null;
    const rel = new URL(req.url).pathname.replace(/^\/api\/auth/, '');
    const group = GROUPS[rel];
    if (!group) return null;

    const r = limit(group, req.headers, await emailOf(req));
    if (r.allowed) return null;
    return Response.json(
      { code: 'RATE_LIMITED' },
      {
        status: 429,
        headers: { 'Retry-After': String(r.retryAfterSeconds), 'Cache-Control': 'no-store' },
      },
    );
  }

  return Object.assign(guard, { limit });
}
