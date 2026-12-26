import { Prisma, type PrismaClient } from '@hsc/db';
import { escapeLike, normalizeSearchQuery } from '@hsc/content-format';
import { numberSetting, settingDefault } from '../settings/registry';
import { PUBLIC_QUESTION_WHERE, SINGLE_PAPER_SLUG } from '@/dto/public/questions';
import {
  SEARCH_PAGE_SIZE,
  SEARCH_TOTAL_CAP,
  searchResultSchema,
  type SearchErrorCode,
  type SearchItemDTO,
  type SearchParams,
  type SearchResultDTO,
} from '@/dto/public/search';
import { authorize, type AuthUser } from '../auth/authorize';
import { appearancesFor, resolveSearchScope, type SearchScope } from '../public-browse';
import { stemExcerpt } from '../questions/excerpt';
import { decodeCursor, encodeCursor, type SearchCursor } from './cursor';
import { buildSnippet } from './snippet';

// Search service (PRD C.5, D.3.7, L.3, L.8). Reads `QuestionSearch` joined to `Question` with every public condition
// (so a stale search row can never surface a draft, sample, examOnly or teacher question, independent of the nightly
// reconciliation) and the row must describe the question's CURRENT version. 4+ normalized characters: word similarity
// (`<%`, GIN trigram index, threshold per transaction); 2–3: escaped ILIKE substring, and 2 characters only inside a
// subject or chapter (L.8). Order: similarity, latest appearance year, question id; keyset cursor; LIMIT 21.

type Db = PrismaClient;

export const DEFAULT_WORD_SIMILARITY_THRESHOLD = settingDefault('searchWordSimilarityThreshold');
const THRESHOLD_KEY = 'searchWordSimilarityThreshold';

export async function loadSearchThreshold(db: Db | Prisma.TransactionClient): Promise<number> {
  const row = await db.appSetting.findUnique({
    where: { key: THRESHOLD_KEY },
    select: { value: true },
  });
  const p = numberSetting('searchWordSimilarityThreshold').safeParse(row?.value);
  return p.success ? p.data : DEFAULT_WORD_SIMILARITY_THRESHOLD;
}

export type SearchOutcome =
  | { status: 200; body: SearchResultDTO }
  | { status: 400; code: SearchErrorCode }
  | { status: 403; code: 'FORBIDDEN' };

interface Hit {
  id: string;
  sim: number;
  y: number;
}

/** A short, stable hash of the search a cursor belongs to (FNV-1a, base36). Not a security boundary. */
export function searchHash(parts: unknown[]): string {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(parts)) {
    h ^= ch.codePointAt(0) as number;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

const yearRange = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const EMPTY: SearchResultDTO = { items: [], nextCursor: null, total: null };

export async function searchQuestions(
  db: Db,
  params: SearchParams,
  user: AuthUser | null,
): Promise<SearchOutcome> {
  if (!authorize(user, 'content.browse').ok) return { status: 403, code: 'FORBIDDEN' };

  let q: { text: string; mode: 'trgm' | 'substring'; length: number } | null = null;
  if (params.q !== undefined && params.q.trim() !== '') {
    const n = normalizeSearchQuery(params.q);
    if (!n.ok) return { status: 400, code: n.code };
    q = { text: n.q, mode: n.mode, length: n.length };
  }
  const scoped =
    params.subject !== undefined || params.chapter !== undefined || params.board !== undefined;
  // C.5 "find by words or by attributes", never "all questions" (L.3): a filter-only search needs a scope.
  if (!q && !scoped) return { status: 400, code: 'NEEDS_QUERY' };
  // L.8: a 2-character pattern cannot use the trigram index, so it runs only inside a subject or chapter.
  if (q && q.length < 3 && params.subject === undefined && params.chapter === undefined)
    return { status: 400, code: 'NEEDS_SCOPE' };

  let cursor: SearchCursor | null = null;
  const hash = searchHash([q?.text ?? null, { ...params, cursor: undefined, q: undefined }]);
  if (params.cursor !== undefined) {
    cursor = decodeCursor(params.cursor);
    if (!cursor || cursor.h !== hash) return { status: 400, code: 'BAD_CURSOR' };
  }

  const scope = await resolveSearchScope(db, params);
  if (!scope) return { status: 200, body: EMPTY };
  const myUser = user && params.my ? user.id : null;

  const conds: Prisma.Sql[] = [
    Prisma.sql`s."isPublic"`,
    Prisma.sql`q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
      AND q."ownerTeacherId" IS NULL AND q."currentVersionId" = s."currentVersionId"`,
  ];
  if (q?.mode === 'trgm') conds.push(Prisma.sql`${q.text}::text <% s."searchText"`);
  if (q?.mode === 'substring')
    conds.push(Prisma.sql`s."searchText" ILIKE ${`%${escapeLike(q.text)}%`} ESCAPE '\\'`);
  pushScope(conds, scope);
  if (params.type) conds.push(Prisma.sql`s.type = ${params.type.toUpperCase()}::"QuestionType"`);
  if (params.yearFrom !== undefined || params.yearTo !== undefined) {
    const from = params.yearFrom ?? 1950;
    const to = params.yearTo ?? new Date().getFullYear();
    conds.push(Prisma.sql`s."years" && ${yearRange(from, Math.max(from, to))}::int[]`);
  }
  if (params.has) conds.push(Prisma.sql`s."latestYear" IS NOT NULL`);
  if (myUser && params.my === 'unseen')
    conds.push(Prisma.sql`NOT EXISTS (SELECT 1 FROM "UserQuestionState" u
      WHERE u."userId" = ${myUser}::uuid AND u."questionId" = s."questionId" AND u."attempts" > 0)`);
  if (myUser && params.my === 'wrong')
    conds.push(Prisma.sql`EXISTS (SELECT 1 FROM "UserQuestionState" u
      WHERE u."userId" = ${myUser}::uuid AND u."questionId" = s."questionId" AND u."lastWasCorrect" = false)`);

  if (myUser && params.my === 'bookmarked')
    conds.push(Prisma.sql`EXISTS (SELECT 1 FROM "Bookmark" bk
      WHERE bk."userId" = ${myUser}::uuid AND bk."questionId" = s."questionId")`);

  const sim = q
    ? Prisma.sql`word_similarity(${q.text}::text, s."searchText")`
    : Prisma.sql`0::real`;
  const where = Prisma.join(conds, ' AND ');
  const after = cursor
    ? Prisma.sql`AND (${sim}, coalesce(s."latestYear", 0), s."questionId")
        < (${cursor.s}::real, ${cursor.y}::int, ${cursor.id}::uuid)`
    : Prisma.empty;
  const from = Prisma.sql`FROM "QuestionSearch" s JOIN "Question" q ON q.id = s."questionId"`;

  const threshold = await loadSearchThreshold(db);
  const { hits, total } = await db.$transaction(async (tx) => {
    // Per transaction only (pooled connections): never a session-wide SET.
    await tx.$executeRaw`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(threshold)}, true)`;
    const rows = await tx.$queryRaw<Hit[]>`
      SELECT s."questionId"::text AS id, (${sim})::real AS sim, coalesce(s."latestYear", 0) AS y
      ${from} WHERE ${where} ${after}
      ORDER BY 2 DESC, 3 DESC, s."questionId" DESC
      LIMIT ${SEARCH_PAGE_SIZE + 1}`;
    let total: { n: number; capped: boolean } | null = null;
    if (user && !cursor) {
      const c = await tx.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM (SELECT 1 ${from} WHERE ${where} LIMIT ${SEARCH_TOTAL_CAP + 1}) t`;
      const n = c[0]?.n ?? 0;
      total = { n: Math.min(n, SEARCH_TOTAL_CAP), capped: n > SEARCH_TOTAL_CAP };
    }
    return { hits: rows, total };
  });

  const page = hits.slice(0, SEARCH_PAGE_SIZE);
  const last = page[page.length - 1];
  const nextCursor =
    hits.length > SEARCH_PAGE_SIZE && last
      ? encodeCursor({ s: Number(last.sim), y: Number(last.y), id: last.id, h: hash })
      : null;
  const items = await loadItems(
    db,
    page.map((h) => h.id),
    q?.text ?? null,
    scope,
  );
  return { status: 200, body: searchResultSchema.parse({ items, nextCursor, total }) };
}

function pushScope(conds: Prisma.Sql[], scope: SearchScope): void {
  if (scope.subject) conds.push(Prisma.sql`s."subjectIds" @> ARRAY[${scope.subject.id}]::uuid[]`);
  if (scope.chapter) conds.push(Prisma.sql`s."chapterIds" @> ARRAY[${scope.chapter.id}]::uuid[]`);
  else if (scope.paper) conds.push(Prisma.sql`s."chapterIds" && ${scope.paper.chapterIds}::uuid[]`);
  if (scope.topic) conds.push(Prisma.sql`s."topicIds" @> ARRAY[${scope.topic.id}]::uuid[]`);
  if (scope.board) conds.push(Prisma.sql`s."examBodyIds" @> ARRAY[${scope.board.id}]::uuid[]`);
}

/** Display data for one page, in hit order, through the public conditions again. */
async function loadItems(
  db: Db,
  ids: string[],
  q: string | null,
  scope: SearchScope,
): Promise<SearchItemDTO[]> {
  if (ids.length === 0) return [];
  const [rows, appearances] = await Promise.all([
    db.question.findMany({
      where: { id: { in: ids }, ...PUBLIC_QUESTION_WHERE },
      select: {
        id: true,
        publicCode: true,
        type: true,
        currentVersion: { select: { stemSource: true } },
        mappings: {
          where: {
            chapter: {
              status: 'ACTIVE',
              paper: { status: 'ACTIVE', subject: { status: 'ACTIVE' } },
            },
          },
          select: {
            chapterId: true,
            isPrimary: true,
            chapter: {
              select: {
                slug: true,
                nameBn: true,
                paper: {
                  select: {
                    slug: true,
                    paperNo: true,
                    nameBn: true,
                    subject: { select: { slug: true, nameBn: true } },
                  },
                },
              },
            },
            topic: { select: { slug: true, nameBn: true, status: true } },
          },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          take: 5,
        },
      },
      take: ids.length,
    }),
    appearancesFor(db, ids),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    if (!r) return [];
    // The mapping inside the searched chapter first, else the primary one.
    const m = r.mappings.find((x) => x.chapterId === scope.chapter?.id) ?? r.mappings[0];
    const seen = appearances.get(id) ?? [];
    const firstSeen = seen[0];
    const paper = m?.chapter.paper;
    return [
      {
        publicCode: r.publicCode,
        type: r.type,
        snippet: buildSnippet(stemExcerpt(r.currentVersion?.stemSource ?? '', 1200), q),
        subject: paper
          ? paper.subject
          : firstSeen
            ? { slug: firstSeen.subjectSlug, nameBn: firstSeen.subjectNameBn }
            : null,
        paper: paper
          ? {
              slug: paper.paperNo === 0 ? SINGLE_PAPER_SLUG : paper.slug,
              nameBn: paper.nameBn,
              isSingle: paper.paperNo === 0,
            }
          : null,
        chapter: m ? { slug: m.chapter.slug, nameBn: m.chapter.nameBn } : null,
        topic:
          m?.topic && m.topic.status === 'ACTIVE'
            ? { slug: m.topic.slug, nameBn: m.topic.nameBn }
            : null,
        appearances: seen.slice(0, 3).map((a) => ({
          bodySlug: a.bodySlug,
          bodyNameBn: a.bodyNameBn,
          isAllBoards: a.isAllBoards,
          year: a.year,
        })),
        moreAppearances: Math.max(0, seen.length - 3),
      },
    ];
  });
}
