import { type NextRequest } from 'next/server';
import { submitInput } from '@/dto/exam/attempt';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { submitAttempt } from '@/lib/exams/attempt';
import { attemptIdParam, readBody, reply, saveLimited } from '@/lib/exams/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/attempts/{id}/submit (PRD G.11): final entries + idempotency key; the attempt is locked, scored in the same
// transaction, and a repeat returns the one existing result. The response carries the status only: the score comes from
// GET /api/attempts/{id}/result.
type Ctx = { params: Promise<{ attemptId: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  const params = attemptIdParam.safeParse(await ctx.params);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  const body = await readBody(req, 16_384);
  if (!body.ok) return body.res;
  const input = submitInput.safeParse(body.json);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });
  const limited = saveLimited(params.data.attemptId);
  if (limited) return limited;
  const session = await currentSession();
  const out = await submitAttempt(
    getPrisma(),
    session?.user ?? null,
    params.data.attemptId,
    input.data,
  );
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
