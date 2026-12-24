import type { NextRequest } from 'next/server';
import { getEnv } from './env';

/** A cookie-bearing POST that is not a server action: refuse anything not sent from one of our own origins. */
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const env = getEnv();
  const allowed = new Set([
    new URL(env.BETTER_AUTH_URL).origin,
    ...env.BETTER_AUTH_TRUSTED_ORIGINS.map((o) => new URL(o).origin),
  ]);
  return allowed.has(origin);
}
