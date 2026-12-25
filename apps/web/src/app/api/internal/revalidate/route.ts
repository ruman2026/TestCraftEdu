import { revalidatePath } from 'next/cache';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import { handleRevalidate } from '@/lib/revalidate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/internal/revalidate (PRD K.7): the worker's on-demand ISR revalidation hook after an import commit or
// rollback, plus the optional Cloudflare purge. A machine endpoint authorized by the shared REVALIDATE_SECRET (no user
// session exists here); off (404) when the secret is unset. Nginx answers 404 for /api/internal/ from outside: the
// worker reaches web on the container network.
export async function POST(req: Request) {
  const env = getEnv();
  return handleRevalidate(req, {
    secret: env.REVALIDATE_SECRET,
    origin: env.BETTER_AUTH_URL,
    cloudflare:
      env.CLOUDFLARE_ZONE_ID && env.CLOUDFLARE_API_TOKEN
        ? { zoneId: env.CLOUDFLARE_ZONE_ID, token: env.CLOUDFLARE_API_TOKEN }
        : null,
    revalidatePath,
    log: getLogger(),
  });
}
