import { type NextRequest } from 'next/server';
import { reviewInput } from '@/dto/exam/result';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { attemptIdParam, generalLimited, reply } from '@/lib/exams/http';
import { loadReview } from '@/lib/exams/result';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/attempts/{id}/review?after=&limit= (STU-08): answers, explanations and correction notices of a SUBMITTED or
// AUTO_SUBMITTED attempt, 50 items a page at most (L.3). Refused while the attempt is open (G.9 #9).
type Ctx = { params: Promise<{ attemptId: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const params = attemptIdParam.safeParse(await ctx.params);
  const q = reviewInput.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  if (!q.success) return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const out = await loadReview(getPrisma(), user, params.data.attemptId, q.data);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
