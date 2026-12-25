'use server';

import { hashIp } from '@hsc/db';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import {
  addQuestionsInput,
  createModelTestInput,
  examIdInput,
  moveQuestionInput,
  pickerQueryInput,
  questionRefInput,
  updateModelTestInput,
  type ModelTestError,
  type PickerPageDTO,
} from '@/dto/admin/model-tests';
import { requirePageAccess } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import {
  addQuestions,
  createModelTest,
  moveQuestion,
  publishModelTest,
  removeQuestion,
  searchPickerQuestions,
  transitionModelTest,
  updateModelTest,
} from '@/lib/exams/model-tests';

// ADM-23 / ADM-24 / OV-42 / OV-43 server actions. Server actions are public POST endpoints: each one authorizes first
// (`exam.manage`: guest -> /login, wrong role -> the 403 page), validates its input with Zod, then calls the service
// function the integration tests exercise. The service authorizes again.

export type ModelTestActionResponse =
  | { ok: true; examId?: string; added?: number; repinned?: number }
  | { ok: false; error: ModelTestError; codes?: string[] };

const PATH = '/admin/model-tests';
const INVALID = { ok: false, error: 'invalid' } as const;

async function actor() {
  const { user } = await requirePageAccess('exam.manage', { nextPath: PATH });
  const ip = clientIp(await headers());
  return { user, ipHash: ip ? hashIp(ip, getEnv().AUDIT_IP_HASH_SECRET) : null };
}

function finish(
  r: { ok: true; [k: string]: unknown } | { ok: false; error: ModelTestError; codes?: string[] },
  examId?: string,
): ModelTestActionResponse {
  if (!r.ok)
    return r.codes ? { ok: false, error: r.error, codes: r.codes } : { ok: false, error: r.error };
  revalidatePath(PATH);
  if (examId) revalidatePath(`${PATH}/${examId}`);
  return {
    ok: true,
    ...(typeof r.examId === 'string' ? { examId: r.examId } : {}),
    ...(typeof r.added === 'number' ? { added: r.added } : {}),
    ...(typeof r.repinned === 'number' ? { repinned: r.repinned } : {}),
  };
}

export async function createModelTestAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = createModelTestInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(await createModelTest(getPrisma(), a, input.data));
}

export async function updateModelTestAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = updateModelTestInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(
    await updateModelTest(getPrisma(), a, input.data.examId, input.data.settings),
    input.data.examId,
  );
}

export async function addQuestionsAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = addQuestionsInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(await addQuestions(getPrisma(), a, input.data), input.data.examId);
}

export async function removeQuestionAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = questionRefInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(await removeQuestion(getPrisma(), a, input.data), input.data.examId);
}

export async function moveQuestionAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = moveQuestionInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(await moveQuestion(getPrisma(), a, input.data), input.data.examId);
}

/** OV-43 confirm. */
export async function publishModelTestAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = examIdInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(await publishModelTest(getPrisma(), a, input.data.examId), input.data.examId);
}

export async function closeModelTestAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = examIdInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(
    await transitionModelTest(getPrisma(), a, input.data.examId, 'close'),
    input.data.examId,
  );
}

export async function archiveModelTestAction(raw: unknown): Promise<ModelTestActionResponse> {
  const a = await actor();
  const input = examIdInput.safeParse(raw);
  if (!input.success) return INVALID;
  return finish(
    await transitionModelTest(getPrisma(), a, input.data.examId, 'archive'),
    input.data.examId,
  );
}

/** OV-42 search (read-only; still a server action so the drawer needs no API route). */
export async function searchPickerAction(
  raw: unknown,
): Promise<{ ok: true; page: PickerPageDTO } | { ok: false; error: ModelTestError }> {
  const a = await actor();
  const input = pickerQueryInput.safeParse(raw);
  if (!input.success) return INVALID;
  const out = await searchPickerQuestions(getPrisma(), a.user, input.data);
  if (out.status === 403) return { ok: false, error: 'forbidden' };
  if (out.status === 404) return { ok: false, error: 'not_found' };
  return { ok: true, page: out.body };
}
