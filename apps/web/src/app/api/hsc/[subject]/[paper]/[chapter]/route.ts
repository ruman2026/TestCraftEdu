import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { chapterQuestionPageSchema } from '@/dto/public/questions';
import { noteQuestionViews } from '@/lib/antibot/fair-use';
import { consumeListLimit } from '@/lib/antibot/limits';
import { authorize } from '@/lib/auth/authorize';
import { currentSession } from '@/lib/auth/guards';
import { clientIp } from '@/lib/client-ip';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { bypassesGating } from '@/lib/gating/preview';
import { loadHscChapterMore } from '@/lib/hsc-pages';
import { DEVICE_COOKIE, ipRangeScopeKey, verifyDeviceCookie } from '@/lib/reveal/guest-limits';

export const runtime = 'nodejs';

// GET /api/hsc/[subject]/[paper]/[chapter]?cursor=…[&topic=…] — "আরও দেখাও" on PUB-11 / PUB-12 (PRD L.3: keyset,
// public page size 20). The public chapter DTO checked by its strict schema, so no answer-bearing field can be
// returned. Covered by N.7.
//
// Free preview (P2-S10a): a guest and a Free student get the list cut at the chapter's free preview, with `locked` after
// the last free question. A Premium student or staff member gets the rest. The guest answer is the same for everyone, so
// it stays publicly cacheable (K.7); a request with a session is answered from the database as that person (the CDN
// bypasses its cache for session cookies, PRD L.5) and is `private, no-store`. Rate limited per PRD L.4 (list routes).

const PUBLIC_CACHE = {
  'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
  'Content-Language': 'bn',
};
const PRIVATE = { 'Cache-Control': 'private, no-store', 'Content-Language': 'bn' };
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

  const p = await ctx.params;
  const view = (await bypassesGating(prisma, user)) ? 'full' : 'free';
  const page = await loadHscChapterMore(
    prisma,
    { ...p, ...(q.data.topic ? { topic: q.data.topic } : {}) },
    q.data.cursor,
    view,
  );
  if (!page) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  await noteQuestionViews(
    prisma,
    user,
    page.items.map((i) => i.publicCode),
  );
  return NextResponse.json(chapterQuestionPageSchema.parse(page), {
    headers: user ? PRIVATE : PUBLIC_CACHE,
  });
}
