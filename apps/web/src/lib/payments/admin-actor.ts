import { hashIp } from '@hsc/db';
import { headers } from 'next/headers';
import type { Action } from '../auth/authorize';
import type { ActorContext } from '../auth/actions';
import { requirePageAccess } from '../auth/guards';
import { clientIp } from '../client-ip';
import { getEnv } from '../env';

/**
 * For the P2-S8b server actions (public POST endpoints): authorize FIRST (a guest goes to sign-in, the wrong role gets the
 * 403 page), then build the actor the services take. The services authorize again.
 */
export async function actionActor(action: Action, nextPath: string): Promise<ActorContext> {
  const { user } = await requirePageAccess(action, { nextPath });
  const ip = clientIp(await headers());
  return { user, ipHash: ip ? hashIp(ip, getEnv().AUDIT_IP_HASH_SECRET) : null };
}

export type ActionResponse =
  { ok: true } | { ok: false; code: string; heldPaymentId?: string | null };

/** Serializable result of a command: only `ok`, a failure `code`, and the holder id of a reopen conflict. */
export function toResponse(
  r: { ok: true } | { ok: false; code: string; heldPaymentId?: string | null },
): ActionResponse {
  return r.ok
    ? { ok: true }
    : {
        ok: false,
        code: r.code,
        ...(r.heldPaymentId !== undefined ? { heldPaymentId: r.heldPaymentId } : {}),
      };
}
