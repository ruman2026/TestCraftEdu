import { Prisma, type PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import { MISTAKE_PAGE_SIZE, mistakeListSchema, type MistakeListDTO } from '@/dto/student/personal';
import { authorize, type AuthUser } from '../auth/authorize';
import {
  PUBLIC_Q_SQL,
  decodePersonalCursor,
  encodePersonalCursor,
  loadQuestionRows,
  resolveSubject,
} from './rows';

// My Mistakes list and manual remove (PRD C.7). A wrong answer enters the notebook in the practice check (P2-S2);
// here the student reads it and removes an entry. Remove and Undo only flip `status` between ACTIVE and REMOVED:
// history is never deleted, and a later wrong answer re-activates the entry on its own.

type Db = PrismaClient | Prisma.TransactionClient;

export type MistakeListOutcome =
  | { status: 200; body: MistakeListDTO }
  | { status: 400; code: 'BAD_CURSOR' }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

export type MistakeChangeOutcome =
  | { status: 200; body: { active: boolean } }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' };

const deny = (user: AuthUser | null) => {
  const d = authorize(user, 'practice.use');
  if (d.ok) return null;
  return d.reason === 'unauthenticated'
    ? ({ status: 401, code: 'LOGIN_REQUIRED' } as const)
    : ({ status: 403, code: 'FORBIDDEN' } as const);
};

interface Hit {
  id: string;
  at: Date;
  wrong: number;
}

export async function listMistakes(
  prisma: PrismaClient,
  user: AuthUser | null,
  opts: { subject?: string; cursor?: string },
): Promise<MistakeListOutcome> {
  const denied = deny(user);
  if (denied || !user) return denied ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const cursor = opts.cursor === undefined ? null : decodePersonalCursor(opts.cursor);
  if (opts.cursor !== undefined && !cursor) return { status: 400, code: 'BAD_CURSOR' };

  const [count, subjects, subject] = await Promise.all([
    countActiveMistakes(prisma, user.id),
    subjectCounts(prisma, user.id),
    resolveSubject(prisma, opts.subject),
  ]);
  if (subject === null)
    return {
      status: 200,
      body: mistakeListSchema.parse({ items: [], nextCursor: null, count, subjects }),
    };

  const conds: Prisma.Sql[] = [
    Prisma.sql`m."userId" = ${user.id}::uuid`,
    Prisma.sql`m."status" = 'ACTIVE'::"MistakeStatus"`,
    PUBLIC_Q_SQL,
  ];
  if (subject)
    conds.push(Prisma.sql`EXISTS (SELECT 1 FROM "QuestionSearch" s
      WHERE s."questionId" = q.id AND s."subjectIds" @> ARRAY[${subject.id}]::uuid[])`);
  if (cursor)
    conds.push(
      Prisma.sql`(m."lastWrongAt", q.id) < (${new Date(cursor.t)}::timestamptz, ${cursor.id}::uuid)`,
    );
  const hits = await prisma.$queryRaw<Hit[]>`
    SELECT q.id::text AS id, m."lastWrongAt" AS at, m."wrongCount" AS wrong
    FROM "MistakeEntry" m JOIN "Question" q ON q.id = m."questionId"
    WHERE ${Prisma.join(conds, ' AND ')}
    ORDER BY m."lastWrongAt" DESC, q.id DESC
    LIMIT ${MISTAKE_PAGE_SIZE + 1}`;
  const page = hits.slice(0, MISTAKE_PAGE_SIZE);
  const last = page[page.length - 1];
  const details = await loadQuestionRows(
    prisma,
    page.map((h) => h.id),
  );
  const items = page.flatMap((h) => {
    const d = details.get(h.id);
    return d ? [{ ...d, wrongCount: h.wrong, lastWrongAt: h.at.toISOString() }] : [];
  });
  return {
    status: 200,
    body: mistakeListSchema.parse({
      items,
      nextCursor:
        hits.length > MISTAKE_PAGE_SIZE && last
          ? encodePersonalCursor({ t: last.at.toISOString(), id: last.id })
          : null,
      count,
      subjects,
    }),
  };
}

/** Active, publicly visible mistakes: the number "আমার ভুলগুলো অনুশীলন করো" practises from. */
export async function countActiveMistakes(db: Db, userId: string): Promise<number> {
  const rows = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM "MistakeEntry" m JOIN "Question" q ON q.id = m."questionId"
    WHERE m."userId" = ${userId}::uuid AND m."status" = 'ACTIVE'::"MistakeStatus" AND ${PUBLIC_Q_SQL}`;
  return rows[0]?.n ?? 0;
}

async function subjectCounts(db: Db, userId: string) {
  const rows = await db.$queryRaw<{ slug: string; nameBn: string; n: number }[]>`
    SELECT sub.slug, sub."nameBn", count(*)::int AS n
    FROM "MistakeEntry" m
    JOIN "Question" q ON q.id = m."questionId"
    JOIN "QuestionSearch" s ON s."questionId" = q.id
    JOIN LATERAL unnest(s."subjectIds") AS sid(id) ON true
    JOIN "Subject" sub ON sub.id = sid.id AND sub.status = 'ACTIVE'
    WHERE m."userId" = ${userId}::uuid AND m."status" = 'ACTIVE'::"MistakeStatus" AND ${PUBLIC_Q_SQL}
    GROUP BY sub.slug, sub."nameBn", sub."sortOrder"
    ORDER BY sub."sortOrder", sub.slug
    LIMIT 30`;
  return rows.map((r) => ({ slug: r.slug, nameBn: r.nameBn, count: r.n }));
}

/**
 * "সরাও" (active=false) and its Undo (active=true). Scoped to the signed-in student's own entry. Remove only touches
 * an ACTIVE entry and Undo only a REMOVED one, so a MASTERED entry is never resurrected by a stray Undo.
 */
export async function setMistakeActive(
  prisma: PrismaClient,
  user: AuthUser | null,
  publicCode: string,
  active: boolean,
): Promise<MistakeChangeOutcome> {
  const denied = deny(user);
  if (denied || !user) return denied ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const q = await prisma.question.findFirst({
    where: { publicCode, ...PUBLIC_QUESTION_WHERE },
    select: { id: true },
  });
  const entry = q
    ? await prisma.mistakeEntry.findUnique({
        where: { userId_questionId: { userId: user.id, questionId: q.id } },
        select: { status: true },
      })
    : null;
  if (!q || !entry) return { status: 404, code: 'NOT_FOUND' };
  await prisma.mistakeEntry.updateMany({
    where: {
      userId: user.id,
      questionId: q.id,
      status: active ? 'REMOVED' : 'ACTIVE',
    },
    data: { status: active ? 'ACTIVE' : 'REMOVED' },
  });
  return { status: 200, body: { active } };
}
