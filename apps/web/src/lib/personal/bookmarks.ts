import { Prisma, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import {
  BOOKMARK_PAGE_SIZE,
  bookmarkListSchema,
  bookmarkToggleSchema,
  type BookmarkListDTO,
  type BookmarkToggleDTO,
} from '@/dto/student/personal';
import { authorize, type AuthUser } from '../auth/authorize';
import {
  PUBLIC_Q_SQL,
  decodePersonalCursor,
  encodePersonalCursor,
  loadQuestionRows,
  resolveSubject,
} from './rows';

// Bookmarks (PRD C.6, D.10). A bookmark references the Question, not a version. Free plan limit `BOOKMARK_MAX`
// (default 200); the limit applies to NEW bookmarks only, so a downgrade never deletes or hides one. Plans and
// entitlements arrive in P2-S8, so until then every student is on the Free limit (the setting below); Premium =
// unlimited plugs in at `bookmarkLimitFor`. The limit check and the insert run under a row lock on the user, so two
// tabs at 199 can never reach 201.

type Db = PrismaClient | Prisma.TransactionClient;

export const BOOKMARK_MAX_FREE_DEFAULT = 200;
const SETTING_KEY = 'bookmarkMaxFree';

/** `null` = unlimited. P2-S8 swaps in the entitlement check; today everyone gets the Free limit. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the entitlement check (P2-S8) needs the user
export async function bookmarkLimitFor(db: Db, _user: AuthUser): Promise<number | null> {
  const row = await db.appSetting.findUnique({
    where: { key: SETTING_KEY },
    select: { value: true },
  });
  const p = z.number().int().min(0).max(100_000).safeParse(row?.value);
  return p.success ? p.data : BOOKMARK_MAX_FREE_DEFAULT;
}

/** Bookmarks the student can see (public questions only), the number the limit and the page header use. */
export async function countBookmarks(db: Db, userId: string): Promise<number> {
  const rows = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM "Bookmark" b JOIN "Question" q ON q.id = b."questionId"
    WHERE b."userId" = ${userId}::uuid AND ${PUBLIC_Q_SQL}`;
  return rows[0]?.n ?? 0;
}

export type BookmarkOutcome =
  | { status: 200; body: BookmarkToggleDTO }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 409; code: 'BOOKMARK_LIMIT'; limit: number; count: number };

const deny = (user: AuthUser | null): BookmarkOutcome | null => {
  const d = authorize(user, 'practice.use');
  if (d.ok) return null;
  return d.reason === 'unauthenticated'
    ? { status: 401, code: 'LOGIN_REQUIRED' }
    : { status: 403, code: 'FORBIDDEN' };
};

/** POST: idempotent add. Already bookmarked = 200 even at the limit; a new one at the limit = 409. */
export async function addBookmark(
  prisma: PrismaClient,
  user: AuthUser | null,
  publicCode: string,
): Promise<BookmarkOutcome> {
  const denied = deny(user);
  if (denied || !user) return denied ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const q = await prisma.question.findFirst({
    where: { publicCode, ...PUBLIC_QUESTION_WHERE },
    select: { id: true },
  });
  if (!q) return { status: 404, code: 'NOT_FOUND' };

  return prisma.$transaction(async (tx): Promise<BookmarkOutcome> => {
    // D.10: serialise this student's quota check and insert.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id}::uuid FOR UPDATE`;
    const limit = await bookmarkLimitFor(tx, user);
    const had = await tx.bookmark.findUnique({
      where: { userId_questionId: { userId: user.id, questionId: q.id } },
      select: { questionId: true },
    });
    let count = await countBookmarks(tx, user.id);
    if (!had) {
      if (limit !== null && count >= limit)
        return { status: 409, code: 'BOOKMARK_LIMIT', limit, count };
      await tx.bookmark.create({ data: { userId: user.id, questionId: q.id } });
      count += 1;
    }
    return { status: 200, body: bookmarkToggleSchema.parse({ bookmarked: true, count, limit }) };
  });
}

/** DELETE: always allowed; removing a bookmark that is not there is a 200 too. */
export async function removeBookmark(
  prisma: PrismaClient,
  user: AuthUser | null,
  publicCode: string,
): Promise<BookmarkOutcome> {
  const denied = deny(user);
  if (denied || !user) return denied ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const q = await prisma.question.findFirst({ where: { publicCode }, select: { id: true } });
  if (!q) return { status: 404, code: 'NOT_FOUND' };
  await prisma.bookmark.deleteMany({ where: { userId: user.id, questionId: q.id } });
  const [count, limit] = await Promise.all([
    countBookmarks(prisma, user.id),
    bookmarkLimitFor(prisma, user),
  ]);
  return { status: 200, body: bookmarkToggleSchema.parse({ bookmarked: false, count, limit }) };
}

export type BookmarkListOutcome =
  | { status: 200; body: BookmarkListDTO }
  | { status: 400; code: 'BAD_CURSOR' }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

interface Hit {
  id: string;
  at: Date;
}

/** STU-12 data: newest first, keyset-paginated (max 20), optional subject filter, count vs limit. */
export async function listBookmarks(
  prisma: PrismaClient,
  user: AuthUser | null,
  opts: { subject?: string; cursor?: string },
): Promise<BookmarkListOutcome> {
  const denied = deny(user);
  if (denied || !user)
    return (denied ?? { status: 401, code: 'LOGIN_REQUIRED' }) as BookmarkListOutcome;
  const cursor = opts.cursor === undefined ? null : decodePersonalCursor(opts.cursor);
  if (opts.cursor !== undefined && !cursor) return { status: 400, code: 'BAD_CURSOR' };

  const [count, limit, subjects] = await Promise.all([
    countBookmarks(prisma, user.id),
    bookmarkLimitFor(prisma, user),
    subjectCounts(prisma, user.id),
  ]);
  const subject = await resolveSubject(prisma, opts.subject);
  if (subject === null)
    return {
      status: 200,
      body: bookmarkListSchema.parse({ items: [], nextCursor: null, count, limit, subjects }),
    };

  const conds: Prisma.Sql[] = [Prisma.sql`b."userId" = ${user.id}::uuid`, PUBLIC_Q_SQL];
  if (subject)
    conds.push(Prisma.sql`EXISTS (SELECT 1 FROM "QuestionSearch" s
      WHERE s."questionId" = q.id AND s."subjectIds" @> ARRAY[${subject.id}]::uuid[])`);
  if (cursor)
    conds.push(
      Prisma.sql`(b."createdAt", q.id) < (${new Date(cursor.t)}::timestamptz, ${cursor.id}::uuid)`,
    );
  const hits = await prisma.$queryRaw<Hit[]>`
    SELECT q.id::text AS id, b."createdAt" AS at
    FROM "Bookmark" b JOIN "Question" q ON q.id = b."questionId"
    WHERE ${Prisma.join(conds, ' AND ')}
    ORDER BY b."createdAt" DESC, q.id DESC
    LIMIT ${BOOKMARK_PAGE_SIZE + 1}`;
  const page = hits.slice(0, BOOKMARK_PAGE_SIZE);
  const last = page[page.length - 1];
  const details = await loadQuestionRows(
    prisma,
    page.map((h) => h.id),
  );
  const items = page.flatMap((h) => {
    const d = details.get(h.id);
    return d ? [{ ...d, bookmarkedAt: h.at.toISOString() }] : [];
  });
  return {
    status: 200,
    body: bookmarkListSchema.parse({
      items,
      nextCursor:
        hits.length > BOOKMARK_PAGE_SIZE && last
          ? encodePersonalCursor({ t: last.at.toISOString(), id: last.id })
          : null,
      count,
      limit,
      subjects,
    }),
  };
}

/** Subject chips: the student's visible bookmarks per (active) subject. */
async function subjectCounts(db: Db, userId: string) {
  const rows = await db.$queryRaw<{ slug: string; nameBn: string; n: number }[]>`
    SELECT sub.slug, sub."nameBn", count(*)::int AS n
    FROM "Bookmark" b
    JOIN "Question" q ON q.id = b."questionId"
    JOIN "QuestionSearch" s ON s."questionId" = q.id
    JOIN LATERAL unnest(s."subjectIds") AS sid(id) ON true
    JOIN "Subject" sub ON sub.id = sid.id AND sub.status = 'ACTIVE'
    WHERE b."userId" = ${userId}::uuid AND ${PUBLIC_Q_SQL}
    GROUP BY sub.slug, sub."nameBn", sub."sortOrder"
    ORDER BY sub."sortOrder", sub.slug
    LIMIT 30`;
  return rows.map((r) => ({ slug: r.slug, nameBn: r.nameBn, count: r.n }));
}
