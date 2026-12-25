import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { reply, rateLimited } from '@/lib/personal/http';
import { listBookmarks } from '@/lib/personal/bookmarks';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/bookmarks?subject=&cursor= (PRD C.6, STU-12): the signed-in student's own bookmarks, newest first,
// max 20 a page. Public questions only; no answer field.
const query = z
  .object({
    subject: z
      .string()
      .regex(/^[a-z0-9-]{1,64}$/)
      .optional(),
    cursor: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,200}$/)
      .optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const q = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = rateLimited(user.id);
    if (limited) return limited;
  }
  const out = await listBookmarks(getPrisma(), user, q.data);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
