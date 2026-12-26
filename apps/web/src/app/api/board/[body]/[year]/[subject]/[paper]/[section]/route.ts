import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { boardPaperMoreSchema } from '@/dto/public/questions';
import { noteQuestionViews } from '@/lib/antibot/fair-use';
import { consumeListLimit } from '@/lib/antibot/limits';
import { authorize } from '@/lib/auth/authorize';
import { currentSession } from '@/lib/auth/guards';
import { loadBoardPaperSection, type BoardPaperParams } from '@/lib/board-pages';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { DEVICE_COOKIE, ipRangeScopeKey, verifyDeviceCookie } from '@/lib/reveal/guest-limits';

export const runtime = 'nodejs';

// GET /api/board/[body]/[year]/[subject]/[paper]/[section]?cursor=… — "আরও দেখাও" on PUB-06 (PRD L.3: keyset on
// (sortKey, id), public page size 20). Public and cacheable like the page itself (K.7): the same public DTO, cut to
// `{ items, nextCursor }` and checked by a strict schema, so no answer-bearing field can be returned. Covered by N.7.
// Rate limited per PRD L.4 (list routes: 600/h per account, 300/h per guest device, 3,000/h per IP range). The 429 is never
// cached, and the route never sets a cookie (a Set-Cookie would make the public response uncacheable). A signed-in
// request is answered `private, no-store`, so a throttled or flagged account never shares a cached copy.

const PUBLIC_CACHE = {
  'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
  'Content-Language': 'bn',
};
const PRIVATE = { 'Cache-Control': 'private, no-store', 'Content-Language': 'bn' };
const NO_STORE = { 'Cache-Control': 'no-store' };
const query = z.object({ cursor: z.string().min(1).max(120) }).strict();

export async function GET(req: NextRequest, ctx: { params: Promise<BoardPaperParams> }) {
  if (!authorize(null, 'content.browse').ok)
    return NextResponse.json({ code: 'FORBIDDEN' }, { status: 403, headers: NO_STORE });
  const q = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success)
    return NextResponse.json({ code: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE });

  const prisma = getPrisma();
  const session = await currentSession();
  const user = session?.user ?? null;
  const secret = getEnv().BETTER_AUTH_SECRET;
  const limit = consumeListLimit({
    userId: user?.id ?? null,
    deviceId: user ? null : verifyDeviceCookie(secret, req.cookies.get(DEVICE_COOKIE)?.value),
    ipScopeKey: ipRangeScopeKey(secret, clientIp(req.headers)),
  });
  if (!limit.allowed)
    return NextResponse.json(
      { code: 'RATE_LIMITED' },
      { status: 429, headers: { ...NO_STORE, 'Retry-After': String(limit.retryAfterSeconds) } },
    );

  const page = await loadBoardPaperSection(prisma, await ctx.params, q.data.cursor);
  if (!page) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  const body = boardPaperMoreSchema.parse({ items: page.items, nextCursor: page.nextCursor });
  await noteQuestionViews(
    prisma,
    user,
    body.items.map((i) => i.question.publicCode),
  );
  return NextResponse.json(body, { headers: user ? PRIVATE : PUBLIC_CACHE });
}
