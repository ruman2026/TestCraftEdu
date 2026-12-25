import { type NextRequest } from 'next/server';
import { saveAnswersInput } from '@/dto/exam/attempt';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { saveAnswers } from '@/lib/exams/attempt';
import { attemptIdParam, readBody, reply, saveLimited } from '@/lib/exams/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/attempts/{id}/answers (PRD G.6): idempotent batch save. The lease is checked first and a stale device gets
// 409 DEVICE_SUPERSEDED with nothing written. Never cached; the body is never logged (G.9 #7). 1,200 requests per
// attempt per hour (L.4). Correctness is not computed here, so every save takes the same code path (G.9 #8).
type Ctx = { params: Promise<{ attemptId: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  const params = attemptIdParam.safeParse(await ctx.params);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  const body = await readBody(req, 16_384);
  if (!body.ok) return body.res;
  const input = saveAnswersInput.safeParse(body.json);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });
  const limited = saveLimited(params.data.attemptId);
  if (limited) return limited;
  const session = await currentSession();
  const out = await saveAnswers(
    getPrisma(),
    session?.user ?? null,
    params.data.attemptId,
    input.data,
  );
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
