import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { reply, rateLimited } from '@/lib/personal/http';
import { loadHomeStrips } from '@/lib/personal/home';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/me/home (PRD C.10, PUB-01): where the student stopped, today's goal ring and the streak. Loaded by the
// browser after hydration; the ISR Home page has none of it. Guests get 401.
export async function GET() {
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = rateLimited(user.id);
    if (limited) return limited;
  }
  const out = await loadHomeStrips(getPrisma(), user);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
