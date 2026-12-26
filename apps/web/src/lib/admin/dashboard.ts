import { Prisma, type PrismaClient } from '@hsc/db';
import { dashboardSchema, type DashboardDTO } from '@/dto/admin/dashboard';
import { can, type AuthUser } from '@/lib/auth/authorize';
import { listScopeSubjectIds } from '@/lib/questions/scope';
import { FAILS_EXPLANATION } from '@/lib/settings/impact';

// ADM-01 loader (PRD J.1). Every figure is one aggregate query (no per-row loops, no unbounded arrays); each tile
// is read only when the viewer's role may see its subject, so a count can never leak what the screen would hide.

/** Audit actions that count as "content work" in the per-member 7-day activity list. */
const WORK_ACTIONS = [
  'question.create',
  'question.version.create',
  'question.publish',
  'question.unpublish',
  'question.archive',
  'question.meta.update',
  'bulk.run',
  'question.merge.into',
  'duplicate.dismiss',
  'duplicate.variant',
  'import.commit.start',
];
export const ACTIVITY_DAYS = 7;
export const COVERAGE_YEARS = 12;

interface PaperCountRow {
  paper_id: string;
  paper_name: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  status: 'PUBLISHED' | 'DRAFT';
  n: bigint;
}

export async function loadDashboard(
  prisma: PrismaClient,
  user: AuthUser,
  now: Date = new Date(),
): Promise<DashboardDTO> {
  const scope = listScopeSubjectIds(user);
  const scopeSql = scope ? Prisma.sql`AND s.id = ANY(${scope}::uuid[])` : Prisma.empty;
  const seeReports = can(user, 'report.handle');
  const seePayments = can(user, 'payment.review');
  const seeImports = can(user, 'import.run');
  // "Content Admin / Super Admin" view of who did what (the same tier that sees every bulk action).
  const seeActivity = can(user, 'question.manage');

  const [paperRows, totals, coverageRows, activity] = await Promise.all([
    // Published / draft per paper. A question mapped to two papers counts in both (the totals below are exact).
    prisma.$queryRaw<PaperCountRow[]>`
      SELECT p.id AS paper_id, p."nameBn" AS paper_name, s.id AS subject_id, s.code AS subject_code,
             s."nameBn" AS subject_name, q.status::text AS status, count(DISTINCT q.id) AS n
      FROM "Question" q
      JOIN "QuestionAcademicMapping" m ON m."questionId" = q.id
      JOIN "Chapter" c ON c.id = m."chapterId"
      JOIN "Paper" p ON p.id = c."paperId"
      JOIN "Subject" s ON s.id = p."subjectId"
      WHERE q."ownerTeacherId" IS NULL AND q."isSample" = false AND q.status IN ('PUBLISHED', 'DRAFT')
        AND p.status <> 'ARCHIVED' AND s.status <> 'ARCHIVED' ${scopeSql}
      GROUP BY p.id, p."nameBn", p."paperNo", s.id, s.code, s."nameBn", s."sortOrder", q.status
      ORDER BY s."sortOrder", s.code, p."paperNo"`,
    totalsOf(prisma, { scope, seeReports, seePayments, seeImports }),
    // Board × year grid (J.1): a source is complete when its appearances reach the expected count (when none is set,
    // when it has any). One cell per (board, year): complete sources / active sources.
    prisma.$queryRaw<
      Array<{ code: string; name: string; year: number; total: bigint; complete: bigint }>
    >`
      SELECT b.code, b."nameBn" AS name, es."examYear" AS year, count(*) AS total,
             count(*) FILTER (WHERE COALESCE(a.c, 0) >= COALESCE(es."expectedQuestionCount", 1)) AS complete
      FROM "ExamSource" es
      JOIN "ExamBody" b ON b.id = es."examBodyId"
      LEFT JOIN (SELECT "examSourceId", count(*) AS c FROM "QuestionAppearance" GROUP BY 1) a
        ON a."examSourceId" = es.id
      WHERE es.status = 'ACTIVE' AND b.status = 'ACTIVE' AND b.type = 'EDUCATION_BOARD'
        AND es."examKind" IN ('HSC_BOARD', 'SSC_BOARD')
        AND es."examYear" IN (
          SELECT DISTINCT "examYear" FROM "ExamSource" ORDER BY "examYear" DESC LIMIT ${COVERAGE_YEARS})
      GROUP BY b.code, b."nameBn", b."sortOrder", es."examYear"
      ORDER BY b."sortOrder", b.code, es."examYear" DESC`,
    seeActivity ? activityOf(prisma, now) : Promise.resolve(null),
  ]);

  const bySubject = new Map<string, DashboardDTO['subjects'][number]>();
  for (const r of paperRows) {
    const n = Number(r.n);
    let s = bySubject.get(r.subject_id);
    if (!s) {
      s = { code: r.subject_code, nameBn: r.subject_name, published: 0, draft: 0, papers: [] };
      bySubject.set(r.subject_id, s);
    }
    let p = s.papers.find((x) => x.id === r.paper_id);
    if (!p) {
      p = { id: r.paper_id, nameBn: r.paper_name, published: 0, draft: 0 };
      s.papers.push(p);
    }
    if (r.status === 'PUBLISHED') p.published = n;
    else p.draft = n;
  }
  // Subject rows show the sum of their papers (a question in two papers of one subject counts twice here; the
  // headline totals above are exact and are what the page leads with).
  for (const s of bySubject.values()) {
    s.published = s.papers.reduce((a, p) => a + p.published, 0);
    s.draft = s.papers.reduce((a, p) => a + p.draft, 0);
  }

  const years = [...new Set(coverageRows.map((r) => r.year))].sort((a, b) => b - a);
  const bodies: DashboardDTO['coverage']['bodies'] = [];
  for (const r of coverageRows)
    if (!bodies.some((b) => b.code === r.code)) bodies.push({ code: r.code, nameBn: r.name });

  return dashboardSchema.parse({
    subjects: [...bySubject.values()],
    totals,
    coverage: {
      years,
      bodies,
      cells: coverageRows.map((r) => ({
        bodyCode: r.code,
        year: r.year,
        complete: Number(r.complete),
        total: Number(r.total),
      })),
    },
    activity,
  });
}

async function totalsOf(
  prisma: PrismaClient,
  o: { scope: string[] | null; seeReports: boolean; seePayments: boolean; seeImports: boolean },
): Promise<DashboardDTO['totals']> {
  // The same "in scope" predicate the list uses: unmapped questions plus the editor's own subjects.
  const inScope: Prisma.QuestionWhereInput = o.scope
    ? {
        OR: [
          { mappings: { none: {} } },
          { mappings: { some: { chapter: { paper: { subjectId: { in: o.scope } } } } } },
        ],
      }
    : {};
  const live: Prisma.QuestionWhereInput = { ownerTeacherId: null, isSample: false, ...inScope };
  const [
    published,
    draft,
    needsChapter,
    withoutExplanation,
    openReports,
    pendingPayments,
    imports,
    dupes,
  ] = await Promise.all([
    prisma.question.count({ where: { ...live, status: 'PUBLISHED' } }),
    prisma.question.count({ where: { ...live, status: 'DRAFT' } }),
    prisma.question.count({
      where: {
        ...live,
        status: { not: 'ARCHIVED' },
        currentVersionId: { not: null },
        mappings: { none: {} },
      },
    }),
    // Published MCQs whose live version has no explanation row at all (a missing tier-1 explanation).
    prisma.question.count({
      // The same predicate OV-29 counts for `requireExplanationToPublish`, so the two numbers agree.
      where: { ...live, ...FAILS_EXPLANATION },
    }),
    o.seeReports
      ? prisma.mistakeReport.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } })
      : Promise.resolve(null),
    o.seePayments ? prisma.payment.count({ where: { status: 'PENDING' } }) : Promise.resolve(null),
    o.seeImports
      ? prisma.importBatch.count({ where: { status: { in: ['VALIDATING', 'COMMITTING'] } } })
      : Promise.resolve(null),
    prisma.duplicatePair.count({ where: { status: 'OPEN' } }),
  ]);
  return {
    published,
    draft,
    needsChapter,
    withoutExplanation,
    openReports,
    pendingPayments,
    importsInProgress: imports,
    openDuplicates: dupes,
  };
}

async function activityOf(prisma: PrismaClient, now: Date): Promise<DashboardDTO['activity']> {
  const since = new Date(now.getTime() - ACTIVITY_DAYS * 24 * 60 * 60 * 1000);
  const rows = await prisma.auditLog.groupBy({
    by: ['actorId'],
    where: { createdAt: { gte: since }, action: { in: WORK_ACTIONS }, actorId: { not: null } },
    _count: { _all: true },
    orderBy: { _count: { actorId: 'desc' } },
    take: 20,
  });
  const ids = rows.flatMap((r) => (r.actorId ? [r.actorId] : []));
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, displayName: true },
  });
  const name = new Map(users.map((u) => [u.id, u.displayName]));
  return rows.flatMap((r) =>
    r.actorId && r._count._all > 0
      ? [{ name: name.get(r.actorId) ?? '—', count: r._count._all }]
      : [],
  );
}
