import { type NextRequest } from 'next/server';
import { parseStatusCodes } from '@/dto/student/personal';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { reply, rateLimited } from '@/lib/personal/http';
import { loadQuestionStatuses } from '@/lib/personal/status';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/me/status?codes=A,B,C (PRD C.10, K.7). Per-question dots (unseen / correct / wrong) and bookmark state for
// the signed-in student, loaded by the browser after hydration so the cacheable pages never carry personal state.
// Max 100 codes. A guest gets 401 (the page then simply shows no dots). Never returns the chosen option or a key.
export async function GET(req: NextRequest) {
  const codes = parseStatusCodes(req.nextUrl.searchParams.get('codes'));
  if (!codes || [...req.nextUrl.searchParams.keys()].length !== 1)
    return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = rateLimited(user.id);
    if (limited) return limited;
  }
  const out = await loadQuestionStatuses(getPrisma(), user, codes);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
