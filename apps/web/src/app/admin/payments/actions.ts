'use server';

import { revalidatePath } from 'next/cache';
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
// authorizes again. The page binds the payment / user / entitlement id, so the browser never chooses which row to change.

const PATH = '/admin/payments';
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
  return done(await approvePayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function rejectPaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  return done(await rejectPayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function editPaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  return done(await editPendingPayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function reopenPaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  return done(await reopenPayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function reversePaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  return done(await reversePayment(getPrisma(), a, paymentId, input), paymentId);
}
export async function grantEntitlementAction(
  paymentId: string,
  userId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  return done(await grantEntitlement(getPrisma(), a, userId, input), paymentId);
}
export async function revokeEntitlementAction(
  paymentId: string,
  entitlementId: string,
  input: unknown,
): Promise<ActionResponse> {
  const a = await actionActor('payment.review', `${PATH}/${paymentId}`);
  return done(await revokeEntitlement(getPrisma(), a, entitlementId, input), paymentId);
}
