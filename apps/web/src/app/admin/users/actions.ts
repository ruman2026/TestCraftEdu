'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { accessInput, restoreInput, suspendInput } from '@/dto/admin/users';
import { restoreUser, suspendUser, updateUserAccess } from '@/lib/auth/actions';
import { DomainError } from '@/lib/auth/errors';
import { getPrisma } from '@/lib/db';
import { actionActor, toResponse, type ActionResponse } from '@/lib/payments/admin-actor';
import { grantEntitlement, revokeEntitlement } from '@/lib/plans/admin';

// ADM-21 server actions (OV-31, OV-32, OV-33). Server actions are public POST endpoints: each authorizes first (the
// action the service itself checks), validates its input with Zod, then calls the service the integration tests exercise.
// The service authorizes again and re-reads the actor's roles inside its transaction (PRD I.6). The user id is bound by
// the page with `.bind`; it travels through the client like any argument, so it is validated as a UUID here.

const uuid = z.uuid();
const NOT_FOUND: ActionResponse = { ok: false, code: 'NOT_FOUND' };
const BAD_REQUEST: ActionResponse = { ok: false, code: 'BAD_REQUEST' };

function refresh(userId: string): void {
  revalidatePath('/admin/users');
  revalidatePath(`/admin/users/${userId}`);
}

/** A domain refusal becomes a plain result the dialog can show; anything else is a real error and rethrows. */
async function run(userId: string, fn: () => Promise<unknown>): Promise<ActionResponse> {
  try {
    await fn();
    refresh(userId);
    return { ok: true };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, code: e.code };
    throw e;
  }
}

export async function suspendUserAction(userId: string, input: unknown): Promise<ActionResponse> {
  const a = await actionActor('user.suspend', `/admin/users/${userId}`);
  if (!uuid.safeParse(userId).success) return NOT_FOUND;
  const v = suspendInput.safeParse(input);
  if (!v.success) return BAD_REQUEST;
  return run(userId, () =>
    suspendUser(getPrisma(), a, { targetUserId: userId, reason: v.data.reason }),
  );
}

export async function restoreUserAction(userId: string, input: unknown): Promise<ActionResponse> {
  const a = await actionActor('user.suspend', `/admin/users/${userId}`);
  if (!uuid.safeParse(userId).success) return NOT_FOUND;
  const v = restoreInput.safeParse(input);
  if (!v.success) return BAD_REQUEST;
  return run(userId, () =>
    restoreUser(getPrisma(), a, { targetUserId: userId, reason: v.data.reason }),
  );
}

export async function updateUserAccessAction(
  userId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('role.assign', `/admin/users/${userId}`);
  if (!uuid.safeParse(userId).success) return NOT_FOUND;
  const v = accessInput.safeParse(input);
  if (!v.success) return BAD_REQUEST;
  return run(userId, () =>
    updateUserAccess(getPrisma(), a, {
      targetUserId: userId,
      ...(v.data.grant ? { grant: v.data.grant } : {}),
      ...(v.data.revoke ? { revoke: v.data.revoke } : {}),
      ...(v.data.subjectIds ? { subjectIds: v.data.subjectIds } : {}),
      ...(v.data.reason ? { reason: v.data.reason } : {}),
    }),
  );
}

// OV-33 from ADM-21: the same services as the payment screen (`payment.review`), revalidating this page instead.
export async function grantUserEntitlementAction(
  userId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `/admin/users/${userId}`);
  if (!uuid.safeParse(userId).success) return NOT_FOUND;
  const r = await grantEntitlement(getPrisma(), a, userId, input);
  if (r.ok) refresh(userId);
  return toResponse(r);
}

export async function revokeUserEntitlementAction(
  userId: string,
  entitlementId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `/admin/users/${userId}`);
  if (!uuid.safeParse(userId).success || !uuid.safeParse(entitlementId).success) return NOT_FOUND;
  const r = await revokeEntitlement(getPrisma(), a, entitlementId, input);
  if (r.ok) refresh(userId);
  return toResponse(r);
}
