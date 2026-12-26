'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createNotice, transitionNotice, updateNotice } from '@/lib/notices/admin';
import { getPrisma } from '@/lib/db';
import { actionActor, type ActionResponse } from '@/lib/payments/admin-actor';

// ADM-22 server actions (OV-30). Authorize first (`notice.manage`: Admin, Super Admin), then call the service the
// integration tests exercise; it validates with Zod, re-reads the actor's roles in its transaction and audit-logs.

const PATH = '/admin/notices';
const uuid = z.uuid();
const NOT_FOUND: ActionResponse = { ok: false, code: 'NOT_FOUND' };

function result(r: { status: number } & ({ body: unknown } | { code: string })): ActionResponse {
  if ('body' in r) {
    revalidatePath(PATH);
    revalidatePath('/me/notices'); // what students see (STU-14)
    return { ok: true };
  }
  return { ok: false, code: r.code };
}

export async function createNoticeAction(input: unknown): Promise<ActionResponse> {
  const a = await actionActor('notice.manage', PATH);
  return result(await createNotice(getPrisma(), a, input));
}

export async function updateNoticeAction(id: string, input: unknown): Promise<ActionResponse> {
  const a = await actionActor('notice.manage', PATH);
  if (!uuid.safeParse(id).success) return NOT_FOUND;
  return result(await updateNotice(getPrisma(), a, id, input));
}

export async function transitionNoticeAction(id: string, action: string): Promise<ActionResponse> {
  const a = await actionActor('notice.manage', PATH);
  if (!uuid.safeParse(id).success) return NOT_FOUND;
  return result(await transitionNotice(getPrisma(), a, id, { action }));
}
