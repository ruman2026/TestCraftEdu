import { hashIp } from '@hsc/db';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';
import type { Action } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { requirePageAccess } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import type { QuestionActor } from '@/lib/questions/service';
import { cloudflarePurge } from '@/lib/revalidate';

// Shared plumbing for the P2-S9a server actions (editor, bulk, duplicates, exam sources). Server actions are public
// POST endpoints: each one authorizes FIRST through `staffActor` (guest -> /login, wrong role -> the 403 page), then
// validates its input with Zod, then calls the service function the integration tests exercise.

export async function staffActor(action: Action, nextPath: string): Promise<QuestionActor> {
  const { user } = await requirePageAccess(action, { nextPath });
  const ip = clientIp(await headers());
  return { user, ipHash: ip ? hashIp(ip, getEnv().AUDIT_IP_HASH_SECRET) : null };
}

export type Forbidden = { ok: false; error: 'forbidden' };
export type Invalid = { ok: false; error: 'invalid' };
export const INVALID: Invalid = { ok: false, error: 'invalid' };

/** Service-level FORBIDDEN (editor scope, merge needs Content Admin) becomes a plain result; the rest rethrows. */
export async function guarded<T>(fn: () => Promise<T>): Promise<T | Forbidden> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DomainError && e.code === 'FORBIDDEN')
      return { ok: false, error: 'forbidden' };
    throw e;
  }
}

/**
 * After a change to public content committed: mark the ISR cache stale for the whole site (a question sits on /q,
 * /board and /hsc pages) and purge Cloudflare when configured (PRD K.7, L.5). Mirrors `hideQuestionAction`.
 */
export async function revalidatePublicContent(reason: string): Promise<void> {
  revalidatePath('/', 'layout');
  const env = getEnv();
  const purge = await cloudflarePurge(
    env.CLOUDFLARE_ZONE_ID && env.CLOUDFLARE_API_TOKEN
      ? { zoneId: env.CLOUDFLARE_ZONE_ID, token: env.CLOUDFLARE_API_TOKEN }
      : null,
    { scope: 'all' },
    env.BETTER_AUTH_URL,
  );
  if (purge === 'failed') getLogger().error('cache.purge_failed', { reason });
}

export const publicCode = z.string().regex(/^Q[0-9A-HJKMNP-TV-Z]{6}$/);
