import { type NextRequest } from 'next/server';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { attemptIdParam, generalLimited, reply } from '@/lib/exams/http';
import { loadResult } from '@/lib/exams/result';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/attempts/{id}/result (STU-07): totals and chapter breakdown of a finished attempt. 409 NOT_FINISHED while the
// attempt is open; a model test before `resultReleaseAt` answers WAITING without a score.
type Ctx = { params: Promise<{ attemptId: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const params = attemptIdParam.safeParse(await ctx.params);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const out = await loadResult(getPrisma(), user, params.data.attemptId);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
