import { Prisma, type PrismaClient } from '@hsc/db';
import {
  OVERDUE_HOURS,
  REPORTS_PER_GROUP,
  REPORT_GROUPS_PAGE_SIZE,
  reportGroupsSchema,
  type ReportGroupsDTO,
} from '@/dto/admin/reports';
import { authorize, type AuthUser } from '../auth/authorize';
import { stemExcerpt } from '../questions/excerpt';

// ADM-14 queue read (PRD C.8, J.8). Live reports (OPEN or IN_REVIEW) grouped by question. Order: more signed-in
// reporters first ("reports from logged-in users weigh higher", C.8), then more reporters, then the oldest report
// first, then the code for a stable keyset cursor. A Content Editor with subject assignments sees only questions in those
// subjects plus unmapped ones, the same scope rule as editing (lib/questions/scope.ts).

export type QueueOutcome =
  | { status: 200; body: ReportGroupsDTO }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

interface Cursor {
  s: number;
  t: number;
  o: string;
  q: string;
}

const encode = (c: Cursor) => Buffer.from(JSON.stringify(c)).toString('base64url');
function decode(raw: string | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(Buffer.from(raw, 'base64url').toString()) as Partial<Cursor>;
    if (
      Number.isInteger(c.s) &&
      Number.isInteger(c.t) &&
      typeof c.o === 'string' &&
      !Number.isNaN(Date.parse(c.o)) &&
      typeof c.q === 'string' &&
      /^[0-9a-f-]{36}$/.test(c.q)
    )
      return c as Cursor;
  } catch {
    /* malformed cursor: first page */
  }
  return null;
}

const LIVE_SQL = Prisma.sql`r."status" IN ('OPEN', 'IN_REVIEW')`;

/** Editors with assigned subjects: unmapped questions or a mapping in one of their subjects (assertQuestionScope's rule). */
function scopeSql(subjectIds: readonly string[]): Prisma.Sql {
  if (subjectIds.length === 0) return Prisma.empty;
  return Prisma.sql`AND (
    NOT EXISTS (SELECT 1 FROM "QuestionAcademicMapping" m WHERE m."questionId" = r."questionId")
    OR EXISTS (
      SELECT 1 FROM "QuestionAcademicMapping" m
      JOIN "Chapter" c ON c.id = m."chapterId"
      JOIN "Paper" p ON p.id = c."paperId"
      WHERE m."questionId" = r."questionId" AND p."subjectId" = ANY(${subjectIds as string[]}::uuid[]))
  )`;
}

/** Subject ids that limit this user, or [] when unscoped (Content Admin, Admin, Super Admin, or an editor with none). */
export function scopeSubjects(user: AuthUser): readonly string[] {
  const unscoped = user.roles.some(
    (r) => r === 'CONTENT_ADMIN' || r === 'ADMIN' || r === 'SUPER_ADMIN',
  );
  return unscoped ? [] : user.editorSubjectIds;
}

export async function countOpenGroups(prisma: PrismaClient, user: AuthUser): Promise<number> {
  const rows = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(DISTINCT r."questionId")::int AS n FROM "MistakeReport" r
    WHERE ${LIVE_SQL} ${scopeSql(scopeSubjects(user))}`;
  return rows[0]?.n ?? 0;
}

export async function listReportGroups(
  prisma: PrismaClient,
  user: AuthUser | null,
  opts: { cursor?: string; now?: Date } = {},
): Promise<QueueOutcome> {
  const d = authorize(user, 'report.handle');
  if (!d.ok)
    return d.reason === 'unauthenticated'
      ? { status: 401, code: 'LOGIN_REQUIRED' }
      : { status: 403, code: 'FORBIDDEN' };
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const now = opts.now ?? new Date();
  const scope = scopeSql(scopeSubjects(user));
  const cur = decode(opts.cursor);
  const after = cur
    ? Prisma.sql`HAVING (
        -(count(*) FILTER (WHERE r."userId" IS NOT NULL))::int, -count(*)::int, min(r."createdAt"), r."questionId")
        > (${-cur.s}::int, ${-cur.t}::int, ${new Date(cur.o)}::timestamptz, ${cur.q}::uuid)`
    : Prisma.empty;
  const page = await prisma.$queryRaw<
    { questionId: string; total: number; signed: number; oldest: Date }[]
  >`
    SELECT r."questionId" AS "questionId", count(*)::int AS total,
           (count(*) FILTER (WHERE r."userId" IS NOT NULL))::int AS signed,
           min(r."createdAt") AS oldest
    FROM "MistakeReport" r
    WHERE ${LIVE_SQL} ${scope}
    GROUP BY r."questionId"
    ${after}
    ORDER BY signed DESC, total DESC, oldest ASC, r."questionId" ASC
    LIMIT ${REPORT_GROUPS_PAGE_SIZE + 1}`;
  const rows = page.slice(0, REPORT_GROUPS_PAGE_SIZE);
  const ids = rows.map((r) => r.questionId);

  const [questions, perGroup, openCount] = await Promise.all([
    prisma.question.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        publicCode: true,
        status: true,
        currentVersion: { select: { versionNo: true, stemSource: true } },
      },
    }),
    Promise.all(
      ids.map((questionId) =>
        prisma.mistakeReport.findMany({
          where: { questionId, status: { in: ['OPEN', 'IN_REVIEW'] } },
          orderBy: [
            { userId: { sort: 'asc', nulls: 'last' } },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
          take: REPORTS_PER_GROUP,
          select: {
            id: true,
            category: true,
            status: true,
            comment: true,
            userId: true,
            createdAt: true,
            questionVersion: { select: { versionNo: true } },
          },
        }),
      ),
    ),
    countOpenGroups(prisma, user),
  ]);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const groups = rows.flatMap((g, i) => {
    const q = byId.get(g.questionId);
    if (!q) return [];
    const ageHours = Math.max(0, Math.floor((now.getTime() - g.oldest.getTime()) / 3_600_000));
    return [
      {
        publicCode: q.publicCode,
        excerpt: q.currentVersion ? stemExcerpt(q.currentVersion.stemSource, 160) : '',
        questionStatus: q.status,
        currentVersionNo: q.currentVersion?.versionNo ?? null,
        total: g.total,
        signedIn: g.signed,
        oldestAt: g.oldest.toISOString(),
        ageHours,
        overdue: ageHours >= OVERDUE_HOURS,
        reports: (perGroup[i] ?? []).map((r) => ({
          id: r.id,
          category: r.category,
          status: r.status,
          comment: r.comment,
          reporter: r.userId ? ('student' as const) : ('guest' as const),
          versionNo: r.questionVersion.versionNo,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    ];
  });
  const last = rows[rows.length - 1];
  return {
    status: 200,
    body: reportGroupsSchema.parse({
      groups,
      nextCursor:
        page.length > REPORT_GROUPS_PAGE_SIZE && last
          ? encode({
              s: last.signed,
              t: last.total,
              o: last.oldest.toISOString(),
              q: last.questionId,
            })
          : null,
      openCount,
    }),
  };
}
