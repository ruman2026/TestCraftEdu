'use server';

import { hashIp } from '@hsc/db';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { codeInput, resolveInput } from '@/dto/admin/reports';
import { requirePageAccess } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import { hideQuestionForCopyright, markInReview, resolveReports } from '@/lib/reports/resolve';
import { cloudflarePurge } from '@/lib/revalidate';
import type { Action } from '@/lib/auth/authorize';
import { z } from 'zod';

// ADM-14 server actions (PRD C.8, J.8). Server actions are public POST endpoints: each one authorizes first (guest ->
// /login, wrong role -> the 403 page), validates its input with Zod, then calls the service function the tests exercise.

type ReportActionError = 'forbidden' | 'not_found' | 'nothing_open' | 'not_published' | 'invalid';
export type ReportActionResponse = { ok: true } | { ok: false; error: ReportActionError };

const PATH = '/admin/reports';
const INVALID = { ok: false, error: 'invalid' } as const;

async function actor(action: Action) {
  const { user } = await requirePageAccess(action, { nextPath: PATH });
  const ip = clientIp(await headers());
  return { user, ipHash: ip ? hashIp(ip, getEnv().AUDIT_IP_HASH_SECRET) : null };
}

const finish = (
  r: { ok: true } | { ok: false; error: ReportActionError },
): ReportActionResponse => {
  if (r.ok) revalidatePath(PATH);
  return r.ok ? { ok: true } : r;
};

export async function markInReviewAction(raw: unknown): Promise<ReportActionResponse> {
  const a = await actor('report.handle');
  const input = codeInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(await markInReview(getPrisma(), a, input.data));
}

export async function resolveReportsAction(raw: unknown): Promise<ReportActionResponse> {
  const a = await actor('report.handle');
  const input = resolveInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(await resolveReports(getPrisma(), a, input.data));
}

const hideInput = z
  .object({ publicCode: codeInput.shape.publicCode, note: z.string().trim().max(500).optional() })
  .strict();

/**
 * OV-35. Admin and Super Admin only (`question.hide`). The service hides the question and refreshes its search row in
 * one transaction; after the commit the public pages are revalidated (Next's ISR cache for the whole site, since the
 * question sits on /q, /board and /hsc pages) and the Cloudflare cache is purged when configured (PRD K.7, L.5).
 */
export async function hideQuestionAction(raw: unknown): Promise<ReportActionResponse> {
  const a = await actor('question.hide');
  const input = hideInput.safeParse(raw);
  if (!input.success) return INVALID;
  const r = await hideQuestionForCopyright(getPrisma(), a, input.data);
  if (!r.ok) return r;
  revalidatePath('/', 'layout');
  const env = getEnv();
  const purge = await cloudflarePurge(
    env.CLOUDFLARE_ZONE_ID && env.CLOUDFLARE_API_TOKEN
      ? { zoneId: env.CLOUDFLARE_ZONE_ID, token: env.CLOUDFLARE_API_TOKEN }
      : null,
    { scope: 'all' },
    env.BETTER_AUTH_URL,
  );
  if (purge === 'failed') getLogger().error('cache.purge_failed', { reason: 'question_hidden' });
  revalidatePath(PATH);
  return { ok: true };
}
