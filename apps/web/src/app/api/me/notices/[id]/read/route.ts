import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { markNoticeRead } from '@/lib/notices/notices';
import { reply, rateLimited } from '@/lib/personal/http';
import { sameOrigin } from '@/lib/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/me/notices/[id]/read (PRD C.11): mark one notice read for the session user. Idempotent. A notice the user
// may not see (other audience, expired, draft) is 404. Guests get 401.
const params = z.object({ id: z.uuid() }).strict();

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return reply(403, { code: 'BAD_ORIGIN' });
  const p = params.safeParse(await ctx.params);
  if (!p.success) return reply(404, { code: 'NOT_FOUND' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = rateLimited(user.id);
    if (limited) return limited;
  }
  const out = await markNoticeRead(getPrisma(), user, p.data.id);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
