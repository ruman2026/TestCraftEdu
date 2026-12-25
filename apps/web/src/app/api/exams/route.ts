import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import {
  boardExamInput,
  createBoardPaperExam,
  createCustomExam,
  customExamInput,
} from '@/lib/exams/create';
import { generalLimited, readBody, reply } from '@/lib/exams/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/exams (PRD C.9, D.6, G.10): create the signed-in student's own exam, `kind` CUSTOM or BOARD_PAPER. Private to
// the student; no questions or answers in the response (the attempt is started with POST /api/attempts).
const kindOnly = z.object({ kind: z.enum(['CUSTOM', 'BOARD_PAPER']) }).loose();

export async function POST(req: NextRequest) {
  const body = await readBody(req, 2_048);
  if (!body.ok) return body.res;
  const kind = kindOnly.safeParse(body.json);
  if (!kind.success) return reply(400, { code: 'BAD_REQUEST' });
  const { kind: k, ...rest } = kind.data;

  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const prisma = getPrisma();
  if (k === 'CUSTOM') {
    const input = customExamInput.safeParse(rest);
    if (!input.success) return reply(400, { code: 'BAD_REQUEST' });
    const out = await createCustomExam(prisma, user, input.data);
    if (out.status === 201) return reply(201, out.body);
    if (out.status === 422) return reply(422, { code: out.code, available: out.available });
    return reply(out.status, { code: out.code });
  }
  const input = boardExamInput.safeParse(rest);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });
  const out = await createBoardPaperExam(prisma, user, input.data);
  if (out.status === 201) return reply(201, out.body);
  if (out.status === 422) return reply(422, { code: out.code, available: out.available });
  return reply(out.status, { code: out.code });
}
