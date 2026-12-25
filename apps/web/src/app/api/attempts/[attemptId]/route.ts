import { type NextRequest } from 'next/server';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadAttempt } from '@/lib/exams/attempt';
import { attemptIdParam, deviceFrom, generalLimited, reply } from '@/lib/exams/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/attempts/{id} (PRD G.7, G.9): items (content only), saved choices as option keys, the server clock and
// deadline, and `deviceStatus`. `private, no-store`; the service worker never caches it. Device id in x-device-id.
type Ctx = { params: Promise<{ attemptId: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const params = attemptIdParam.safeParse(await ctx.params);
  const device = deviceFrom(req);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  if (!device) return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const out = await loadAttempt(getPrisma(), user, params.data.attemptId, device);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
