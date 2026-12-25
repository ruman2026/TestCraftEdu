import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { chapterQuestionPageSchema } from '@/dto/public/questions';
import { authorize } from '@/lib/auth/authorize';
import { getPrisma } from '@/lib/db';
import { loadHscChapterMore } from '@/lib/hsc-pages';

export const runtime = 'nodejs';

// GET /api/hsc/[subject]/[paper]/[chapter]?cursor=…[&topic=…] — "আরও দেখাও" on PUB-11 / PUB-12 (PRD L.3: keyset,
// public page size 20). Public and cacheable like the pages (K.7): the public chapter DTO checked by its strict
// schema, so no answer-bearing field can be returned. Covered by N.7.

const PUBLIC_CACHE = {
  'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
  'Content-Language': 'bn',
};
const NO_STORE = { 'Cache-Control': 'no-store' };
const query = z
  .object({
    cursor: z.string().min(1).max(120),
    topic: z
      .string()
      .regex(/^[a-z0-9-]{1,64}$/)
      .optional(),
  })
  .strict();

type P = { subject: string; paper: string; chapter: string };

export async function GET(req: NextRequest, ctx: { params: Promise<P> }) {
  if (!authorize(null, 'content.browse').ok)
    return NextResponse.json({ code: 'FORBIDDEN' }, { status: 403, headers: NO_STORE });
  const q = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success)
    return NextResponse.json({ code: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE });
  const p = await ctx.params;
  const page = await loadHscChapterMore(
    getPrisma(),
    { ...p, ...(q.data.topic ? { topic: q.data.topic } : {}) },
    q.data.cursor,
  );
  if (!page) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  return NextResponse.json(chapterQuestionPageSchema.parse(page), { headers: PUBLIC_CACHE });
}
