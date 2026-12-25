import { type NextRequest } from 'next/server';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { previewCustomExam, previewInput } from '@/lib/exams/create';
import { generalLimited, reply } from '@/lib/exams/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/exams/preview?subject=&paper=&chapters=c1,c2&topic=&count= (STU-04 summary line): how many questions the
// choice would give. Counts only; no question content and nothing is created.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const parsed = previewInput.safeParse({
    subject: p.get('subject') ?? undefined,
    paper: p.get('paper') ?? undefined,
    chapters: (p.get('chapters') ?? '').split(',').filter(Boolean),
    topic: p.get('topic') ?? undefined,
    count: Number(p.get('count')),
  });
  if (!parsed.success) return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const out = await previewCustomExam(getPrisma(), user, parsed.data);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
