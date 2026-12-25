import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { generalLimited, reply } from '@/lib/exams/http';
import { loadExamsHub } from '@/lib/exams/hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/exams/hub (STU-03): the signed-in student's open and recent attempts.
export async function GET() {
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const out = await loadExamsHub(getPrisma(), user);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
