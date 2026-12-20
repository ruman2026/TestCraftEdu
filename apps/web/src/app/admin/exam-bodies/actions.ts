'use server';

import { hashIp } from '@hsc/db';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import type {
  ActionResult,
  ArchiveImpactDTO,
  ExamBodyFormValues,
  NodeStatus,
} from '@/dto/admin/academic';
import {
  createExamBody,
  examBodyImpact,
  setExamBodyStatus,
  updateExamBody,
  type AcademicActor,
} from '@/lib/academic/service';
import { requirePageAccess } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';

async function actor(): Promise<AcademicActor> {
  const { user } = await requirePageAccess('academic.manage', { nextPath: '/admin/exam-bodies' });
  const ip = clientIp(await headers());
  return { user, ipHash: ip ? hashIp(ip, getEnv().AUDIT_IP_HASH_SECRET) : null };
}

const done = (r: ActionResult): ActionResult => {
  if (r.ok) revalidatePath('/admin/exam-bodies');
  return r;
};

export async function createExamBodyAction(values: ExamBodyFormValues): Promise<ActionResult> {
  return done(await createExamBody(getPrisma(), await actor(), { values }));
}

export async function updateExamBodyAction(
  id: string,
  values: ExamBodyFormValues,
): Promise<ActionResult> {
  return done(await updateExamBody(getPrisma(), await actor(), { id, values }));
}

export async function setExamBodyStatusAction(
  id: string,
  status: NodeStatus,
): Promise<ActionResult> {
  return done(await setExamBodyStatus(getPrisma(), await actor(), { id, status }));
}

export async function examBodyImpactAction(id: string): Promise<ArchiveImpactDTO> {
  return examBodyImpact(getPrisma(), await actor(), { id });
}
