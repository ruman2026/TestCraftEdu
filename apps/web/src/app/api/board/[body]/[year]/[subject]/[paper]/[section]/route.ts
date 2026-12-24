import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { boardPaperMoreSchema } from '@/dto/public/questions';
import { authorize } from '@/lib/auth/authorize';
import { loadBoardPaperSection, type BoardPaperParams } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';

export const runtime = 'nodejs';

// GET /api/board/[body]/[year]/[subject]/[paper]/[section]?cursor=… — "আরও দেখাও" on PUB-06 (PRD L.3: keyset on
// (sortKey, id), public page size 20). Public and cacheable like the page itself (K.7): the same public DTO, cut to
// `{ items, nextCursor }` and checked by a strict schema, so no answer-bearing field can be returned. Covered by N.7.

const PUBLIC_CACHE = {
  'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
  'Content-Language': 'bn',
};
const NO_STORE = { 'Cache-Control': 'no-store' };
const query = z.object({ cursor: z.string().min(1).max(120) }).strict();

export async function GET(req: NextRequest, ctx: { params: Promise<BoardPaperParams> }) {
  if (!authorize(null, 'content.browse').ok)
    return NextResponse.json({ code: 'FORBIDDEN' }, { status: 403, headers: NO_STORE });
  const q = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success)
    return NextResponse.json({ code: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE });
  const page = await loadBoardPaperSection(getPrisma(), await ctx.params, q.data.cursor);
  if (!page) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  const body = boardPaperMoreSchema.parse({ items: page.items, nextCursor: page.nextCursor });
  return NextResponse.json(body, { headers: PUBLIC_CACHE });
}
