'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import { actionActor } from '@/lib/payments/admin-actor';
import { createAccount, updateAccount } from '@/lib/plans/admin';

// ADM-19 / OV-41 server actions. Authorize first (`plan.manage`); the service validates, normalises the number and
// writes the audit entry in the same transaction.

const PATH = '/admin/payment-accounts';
export type AccountActionResponse = { ok: true } | { ok: false; code: string };

export async function createAccountAction(input: unknown): Promise<AccountActionResponse> {
  const a = await actionActor('plan.manage', PATH);
  const r = await createAccount(getPrisma(), a, input);
  if (!r.ok) return { ok: false, code: r.code };
  revalidatePath(PATH);
  return { ok: true };
}

export async function updateAccountAction(
  id: string,
  input: unknown,
): Promise<AccountActionResponse> {
  const a = await actionActor('plan.manage', PATH);
  if (!z.uuid().safeParse(id).success) return { ok: false, code: 'NOT_FOUND' };
  const r = await updateAccount(getPrisma(), a, id, input);
  if (!r.ok) return { ok: false, code: r.code };
  revalidatePath(PATH);
  return { ok: true };
}
