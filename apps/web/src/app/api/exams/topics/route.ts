import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { examTopicsSchema } from '@/dto/exam/builder';
import { authorize } from '@/lib/auth/authorize';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { generalLimited, reply } from '@/lib/exams/http';
import { listHscTopics } from '@/lib/public-browse';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/exams/topics?subject=&paper=&chapter= (STU-04 টাইপ picker): the chapter's active topics in sort order.
// Names and slugs only, so the builder can number them by position (locked টাইপ rule). No question content.
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(80);
const query = z.object({ subject: slug, paper: slug, chapter: slug }).strict();

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const parsed = query.safeParse({
    subject: p.get('subject') ?? undefined,
    paper: p.get('paper') ?? undefined,
    chapter: p.get('chapter') ?? undefined,
  });
  if (!parsed.success) return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (!user) return reply(401, { code: 'LOGIN_REQUIRED' });
  if (!authorize(user, 'practice.use').ok) return reply(403, { code: 'FORBIDDEN' });
  const limited = generalLimited(user.id);
  if (limited) return limited;
  const tree = await listHscTopics(
    getPrisma(),
    parsed.data.subject,
    parsed.data.paper,
    parsed.data.chapter,
  );
  if (!tree) return reply(404, { code: 'NOT_FOUND' });
  return reply(
    200,
    examTopicsSchema.parse({ topics: tree.items.map((t) => ({ slug: t.slug, nameBn: t.nameBn })) }),
  );
}
