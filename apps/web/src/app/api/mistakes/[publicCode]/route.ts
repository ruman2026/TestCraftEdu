import { type NextRequest } from 'next/server';
import { publicCodeInput } from '@/dto/public/questions';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { reply, rateLimited } from '@/lib/personal/http';
import { setMistakeActive } from '@/lib/personal/mistakes';
import { sameOrigin } from '@/lib/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// DELETE /api/mistakes/[publicCode] = "সরাও" (manual remove); POST = Undo (PRD C.7, STU-11). Only the student's own
// entry; the status flips between ACTIVE and REMOVED and no row is deleted.
type Ctx = { params: Promise<{ publicCode: string }> };

async function handle(req: NextRequest, ctx: Ctx, active: boolean) {
  if (!sameOrigin(req)) return reply(403, { code: 'BAD_ORIGIN' });
  const params = publicCodeInput.safeParse(await ctx.params);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = rateLimited(user.id);
    if (limited) return limited;
  }
  const out = await setMistakeActive(getPrisma(), user, params.data.publicCode, active);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}

export const POST = (req: NextRequest, ctx: Ctx) => handle(req, ctx, true);
export const DELETE = (req: NextRequest, ctx: Ctx) => handle(req, ctx, false);
