import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { reply, rateLimited } from '@/lib/personal/http';
import { listNotices } from '@/lib/notices/notices';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/me/notices (PRD C.11, STU-14): active notices for the signed-in user, pinned first then newest, with read
// state. Never cached. A guest gets 401.
export async function GET() {
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = rateLimited(user.id);
    if (limited) return limited;
  }
  const out = await listNotices(getPrisma(), user);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
