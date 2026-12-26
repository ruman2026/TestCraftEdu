'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import {
  approvePayment,
  editPendingPayment,
  rejectPayment,
  reopenPayment,
  reversePayment,
} from '@/lib/payments/admin';
import { actionActor, toResponse, type ActionResponse } from '@/lib/payments/admin-actor';
import { grantEntitlement, revokeEntitlement } from '@/lib/plans/admin';

// ADM-16 server actions (OV-33, OV-36..OV-40). Server actions are public POST endpoints: each authorizes first
// (`payment.review`), then calls the service the integration tests exercise, which validates its input with Zod and
// authorizes again. The page binds the payment / user / entitlement id with `.bind`; those arguments travel through the
// client like any other, so each id is validated as a UUID here (any admin may act on any payment, so a replayed id
// grants nothing the admin did not already have).

const PATH = '/admin/payments';
const uuid = z.uuid();
const NOT_FOUND: ActionResponse = { ok: false, code: 'NOT_FOUND' };
const valid = (...ids: string[]) => ids.every((i) => uuid.safeParse(i).success);
async function done(
  r: Parameters<typeof toResponse>[0],
  paymentId?: string,
): Promise<ActionResponse> {
  if (r.ok) {
    revalidatePath(PATH);
    if (paymentId) revalidatePath(`${PATH}/${paymentId}`);
  }
  return toResponse(r);
}

export async function approvePaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  if (!valid(paymentId)) return NOT_FOUND;
  return done(await approvePayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function rejectPaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  if (!valid(paymentId)) return NOT_FOUND;
  return done(await rejectPayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function editPaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  if (!valid(paymentId)) return NOT_FOUND;
  return done(await editPendingPayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function reopenPaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  if (!valid(paymentId)) return NOT_FOUND;
  return done(await reopenPayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function reversePaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  if (!valid(paymentId)) return NOT_FOUND;
  return done(await reversePayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function grantEntitlementAction(
  paymentId: string,
  userId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  if (!valid(paymentId, userId)) return NOT_FOUND;
  return done(await grantEntitlement(getPrisma(), a, userId, input), paymentId);
}
export async function revokeEntitlementAction(
  paymentId: string,
  entitlementId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  if (!valid(paymentId, entitlementId)) return NOT_FOUND;
  return done(await revokeEntitlement(getPrisma(), a, entitlementId, input), paymentId);
}
