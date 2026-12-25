import { type NextRequest } from 'next/server';
import { publicCodeInput } from '@/dto/public/questions';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { reply, rateLimited } from '@/lib/personal/http';
import { addBookmark, removeBookmark } from '@/lib/personal/bookmarks';
import { sameOrigin } from '@/lib/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/bookmarks/[publicCode] (add) and DELETE (remove), PRD C.6. The path segment is the question's public code
// (the only question identifier the public DTOs expose; the internal id never reaches the browser). Both are
// idempotent: adding twice keeps one row and still answers 200; at the Free limit a NEW bookmark is 409
// BOOKMARK_LIMIT while an existing one stays 200. Scoped to the session user; guests get 401.
type Ctx = { params: Promise<{ publicCode: string }> };

async function handle(req: NextRequest, ctx: Ctx, add: boolean) {
  if (!sameOrigin(req)) return reply(403, { code: 'BAD_ORIGIN' });
  const params = publicCodeInput.safeParse(await ctx.params);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = rateLimited(user.id);
    if (limited) return limited;
  }
  const prisma = getPrisma();
  const out = add
    ? await addBookmark(prisma, user, params.data.publicCode)
    : await removeBookmark(prisma, user, params.data.publicCode);
  if (out.status === 200) return reply(200, out.body);
  if (out.status === 409) return reply(409, { code: out.code, limit: out.limit, count: out.count });
  return reply(out.status, { code: out.code });
}

export const POST = (req: NextRequest, ctx: Ctx) => handle(req, ctx, true);
export const DELETE = (req: NextRequest, ctx: Ctx) => handle(req, ctx, false);
