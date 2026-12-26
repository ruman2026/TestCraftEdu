import type { PrismaClient, Prisma } from '@hsc/db';
import {
  PUBLIC_QUESTION_WHERE,
  SINGLE_PAPER_SLUG,
  appearanceSelect,
  boardChooserSchema,
  boardListSchema,
  boardPaperPageSchema,
  boardPapersSchema,
  boardSubjectsSchema,
  boardYearsSchema,
  chapterQuestionPageSchema,
  hscChapterListSchema,
  hscPaperListSchema,
  hscSubjectListSchema,
  hscTopicListSchema,
  publicQuestionSelect,
  questionPageSchema,
  toAppearanceDTO,
  toPublicQuestionDTO,
  variationSchema,
  VARIATIONS_MAX,
  type VariationDTO,
  type AppearanceDTO,
  type BoardPaperPageDTO,
  type ChapterQuestionPageDTO,
  type PublicQuestionDTO,
  type QuestionPageDTO,
} from '@/dto/public/questions';
import { searchFacetsSchema, type SearchFacetsDTO } from '@/dto/public/search';
import { z } from 'zod';
import { chapterPreviewCutoff, readDefaultPreviewPercent } from './gating/preview';
import { stemExcerpt } from './questions/excerpt';

// Public browse queries (PRD B.2 P2-S1, C.2, C.3, D.3.1, K.7, L.3). Guests reach all of this, so every query
// spreads PUBLIC_QUESTION_WHERE (PUBLISHED, not sample, not examOnly, not teacher-private) and only ACTIVE
// academic nodes with an all-ACTIVE ancestor chain show (PRD D.2). Reads use the explicit selects of
// dto/public, which contain no answer-bearing column. Lists are keyset-paginated, public max page 20.

type Db = PrismaClient | Prisma.TransactionClient;
type Section = 'MCQ' | 'CQ' | 'COMBINED';

export const PUBLIC_PAGE_MAX = 20;
export const PUBLIC_PAGE_DEFAULT = 20;
const BOARD_KINDS = ['HSC_BOARD', 'SSC_BOARD'] as const;
const HSC_LEVEL_SLUG = 'hsc';

export const clampPageSize = (n: number | undefined): number =>
  Math.min(
    PUBLIC_PAGE_MAX,
    Math.max(1, Math.trunc(n ?? PUBLIC_PAGE_DEFAULT) || PUBLIC_PAGE_DEFAULT),
  );

const boardCursor = z
  .string()
  .regex(/^\d{1,9}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const idCursor = z.uuid();

/** Section slugs in URLs are lowercase (PRD K.7). */
export const sectionFromSlug = (s: string): Section | null =>
  s === 'mcq' ? 'MCQ' : s === 'cq' ? 'CQ' : s === 'combined' ? 'COMBINED' : null;

/** Active nodes only: the chain of an ExamSource's academic ancestors (PRD D.2). */
const activeSubject = {
  status: 'ACTIVE',
  curriculumVersion: { status: 'ACTIVE', level: { status: 'ACTIVE' } },
} as const satisfies Prisma.SubjectWhereInput;

const publicAppearance = {
  question: PUBLIC_QUESTION_WHERE,
} as const satisfies Prisma.QuestionAppearanceWhereInput;

const boardSourceWhere = (
  extra: Prisma.ExamSourceWhereInput = {},
): Prisma.ExamSourceWhereInput => ({
  status: 'ACTIVE',
  examKind: { in: [...BOARD_KINDS] },
  setCode: null,
  examBody: { status: 'ACTIVE' },
  subject: activeSubject,
  OR: [{ paperId: null }, { paper: { status: 'ACTIVE' } }],
  appearances: { some: publicAppearance },
  ...extra,
});

// ───────── Board flow (PRD C.3, PUB-02…PUB-06) ─────────

const SECTION_ORDER: readonly Section[] = ['MCQ', 'CQ', 'COMBINED'];
const ALL_BOARDS_CODE = 'ALL_BOARDS';

/** The board selector is education boards only (universities and institutions are admission, Phase 4). */
const boardBodyWhere = (slug?: string): Prisma.ExamBodyWhereInput => ({
  status: 'ACTIVE',
  type: 'EDUCATION_BOARD',
  ...(slug === undefined ? {} : { slug }),
});

const bodySelect = {
  slug: true,
  code: true,
  nameBn: true,
  nameEn: true,
} as const satisfies Prisma.ExamBodySelect;
type BodyRow = Prisma.ExamBodyGetPayload<{ select: typeof bodySelect }>;
const toBody = ({ code, ...b }: BodyRow) => ({ ...b, isAllBoards: code === ALL_BOARDS_CODE });

async function findBoardBody(db: Db, slug: string) {
  const b = await db.examBody.findFirst({ where: boardBodyWhere(slug), select: bodySelect });
  return b ? toBody(b) : null;
}

/**
 * The paper segment of a board URL (PRD K.7): `single` is a subject's one paper (paperNo 0, or a source with no
 * paper); any other slug is a numbered paper, so `/ict/<paper slug>` never duplicates `/ict/single`.
 */
const paperWhere = (paperSlug: string): Prisma.ExamSourceWhereInput =>
  paperSlug === SINGLE_PAPER_SLUG
    ? { OR: [{ paperId: null }, { paper: { paperNo: 0, status: 'ACTIVE' } }] }
    : { paper: { status: 'ACTIVE', slug: paperSlug, paperNo: { not: 0 } } };

const bySectionOrder = <T extends { section: Section }>(xs: T[]): T[] =>
  [...xs].sort((a, b) => SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section));

/** Home's board chips: boards that have published board papers (reviewed in P2-S1b). */
export async function listBoards(db: Db) {
  const rows = await db.examBody.findMany({
    where: { status: 'ACTIVE', examSources: { some: boardSourceWhere() } },
    select: { slug: true, nameBn: true, nameEn: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    take: 50,
  });
  return boardListSchema.parse({ items: rows });
}

/** PUB-02: every active education board (nine boards + সকল বোর্ড), published papers or not. */
export async function listBoardChooser(db: Db) {
  const rows = await db.examBody.findMany({
    where: boardBodyWhere(),
    select: bodySelect,
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    take: 50,
  });
  return boardChooserSchema.parse({ items: rows.map(toBody) });
}

/**
 * PUB-03: years newest first, each with its number of published papers. A paper is one (subject, paper) pair, so
 * the MCQ and CQ sources of "পদার্থবিজ্ঞান ১ম পত্র" count once. `null` = no such active board.
 */
export async function listBoardYears(db: Db, bodySlug: string) {
  const body = await findBoardBody(db, bodySlug);
  if (!body) return null;
  const papers = await db.examSource.groupBy({
    by: ['examYear', 'subjectId', 'paperId'],
    where: boardSourceWhere({ examBody: boardBodyWhere(bodySlug) }),
  });
  const perYear = new Map<number, number>();
  for (const p of papers) perYear.set(p.examYear, (perYear.get(p.examYear) ?? 0) + 1);
  return boardYearsSchema.parse({
    body,
    items: [...perYear]
      .sort((a, b) => b[0] - a[0])
      .slice(0, 60)
      .map(([year, paperCount]) => ({ year, paperCount })),
  });
}

/** PUB-04: subjects with at least one published paper for the board and year. `null` = no such board. */
export async function listBoardSubjects(db: Db, bodySlug: string, year: number) {
  const body = await findBoardBody(db, bodySlug);
  if (!body) return null;
  const papers = await db.examSource.groupBy({
    by: ['subjectId', 'paperId'],
    where: boardSourceWhere({ examBody: boardBodyWhere(bodySlug), examYear: year }),
  });
  const perSubject = new Map<string, number>();
  for (const p of papers) perSubject.set(p.subjectId, (perSubject.get(p.subjectId) ?? 0) + 1);
  const subjects =
    perSubject.size === 0
      ? []
      : await db.subject.findMany({
          where: { ...activeSubject, id: { in: [...perSubject.keys()] } },
          select: { id: true, slug: true, nameBn: true, nameEn: true },
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          take: 100,
        });
  return boardSubjectsSchema.parse({
    body,
    year,
    items: subjects.map(({ id, ...s }) => ({ ...s, paperCount: perSubject.get(id) ?? 0 })),
  });
}

/**
 * PUB-05: every active paper of the subject with its published question count per section. A paper with no
 * published section stays listed (honest "not added yet", not hidden). `null` = no such board, or the subject has
 * no published paper that year.
 */
export async function listBoardPapers(db: Db, bodySlug: string, year: number, subjectSlug: string) {
  const body = await findBoardBody(db, bodySlug);
  if (!body) return null;
  const inYear = boardSourceWhere({ examBody: boardBodyWhere(bodySlug), examYear: year });
  const subject = await db.subject.findFirst({
    where: { ...activeSubject, slug: subjectSlug, examSources: { some: inYear } },
    select: {
      id: true,
      slug: true,
      nameBn: true,
      papers: {
        where: { status: 'ACTIVE' },
        select: { id: true, slug: true, paperNo: true, nameBn: true },
        orderBy: [{ sortOrder: 'asc' }, { paperNo: 'asc' }],
        take: 10,
      },
    },
    orderBy: { id: 'asc' },
  });
  if (!subject) return null;
  const sources = await db.examSource.findMany({
    where: { ...inYear, subjectId: subject.id },
    select: {
      section: true,
      paperId: true,
      _count: { select: { appearances: { where: publicAppearance } } },
    },
    orderBy: { id: 'asc' },
    take: 60,
  });
  /** paperId ('' = a source with no paper row) → section → published questions. */
  const byPaper = new Map<string, Map<Section, number>>();
  for (const s of sources) {
    const m = byPaper.get(s.paperId ?? '') ?? new Map<Section, number>();
    if (!m.has(s.section)) m.set(s.section, s._count.appearances);
    byPaper.set(s.paperId ?? '', m);
  }
  const sectionsOf = (m: Map<Section, number> | undefined) =>
    bySectionOrder([...(m ?? [])].map(([section, count]) => ({ section, count })));
  const items = subject.papers.map((p) => {
    const single = p.paperNo === 0;
    return {
      slug: single ? SINGLE_PAPER_SLUG : p.slug,
      nameBn: p.nameBn,
      isSingle: single,
      sections: sectionsOf(byPaper.get(p.id) ?? (single ? byPaper.get('') : undefined)),
    };
  });
  if (byPaper.has('') && !subject.papers.some((p) => p.paperNo === 0))
    items.unshift({
      slug: SINGLE_PAPER_SLUG,
      nameBn: '',
      isSingle: true,
      sections: sectionsOf(byPaper.get('')),
    });
  return boardPapersSchema.parse({
    body,
    year,
    subject: { slug: subject.slug, nameBn: subject.nameBn },
    items,
  });
}

/** "Appeared in" for many questions in one query (same rule as the question page: active sources and bodies). */
export async function appearancesFor(db: Db, ids: string[]): Promise<Map<string, AppearanceDTO[]>> {
  const out = new Map<string, AppearanceDTO[]>();
  if (ids.length === 0) return out;
  const seen = await db.questionAppearance.findMany({
    where: {
      questionId: { in: ids },
      examSource: { status: 'ACTIVE', examBody: { status: 'ACTIVE' } },
    },
    select: { questionId: true, ...appearanceSelect },
    orderBy: [{ examSource: { examYear: 'desc' } }, { id: 'asc' }],
    take: ids.length * 30,
  });
  for (const { questionId, ...a } of seen) {
    const list = out.get(questionId) ?? [];
    if (list.length < 100) list.push(toAppearanceDTO(a));
    out.set(questionId, list);
  }
  return out;
}

/**
 * The canonical board ExamSource of one paper section (PRD C.3, D.4.3), for board-paper practice. `null` = no such
 * active board, paper or section with published questions.
 */
export async function resolveBoardSource(
  db: Db,
  input: Omit<BoardPaperInput, 'cursor' | 'limit'>,
): Promise<{
  sourceId: string;
  body: { slug: string; nameBn: string; isAllBoards: boolean };
  subject: { slug: string; nameBn: string };
  paper: { slug: string; nameBn: string; isSingle: boolean };
} | null> {
  const body = await findBoardBody(db, input.bodySlug);
  if (!body) return null;
  const single = input.paperSlug === SINGLE_PAPER_SLUG;
  const source = await db.examSource.findFirst({
    where: boardSourceWhere({
      examBody: boardBodyWhere(input.bodySlug),
      examYear: input.year,
      section: input.section,
      subject: { ...activeSubject, slug: input.subjectSlug },
      ...paperWhere(input.paperSlug),
    }),
    select: {
      id: true,
      subject: { select: { slug: true, nameBn: true } },
      paper: { select: { nameBn: true } },
    },
    orderBy: { id: 'asc' },
  });
  if (!source) return null;
  return {
    sourceId: source.id,
    body: { slug: body.slug, nameBn: body.nameBn, isAllBoards: body.isAllBoards },
    subject: source.subject,
    paper: {
      slug: single ? SINGLE_PAPER_SLUG : input.paperSlug,
      nameBn: source.paper?.nameBn ?? '',
      isSingle: single,
    },
  };
}

export interface BoardPaperInput {
  bodySlug: string;
  year: number;
  subjectSlug: string;
  paperSlug: string;
  section: Section;
  cursor?: string | undefined;
  limit?: number | undefined;
}

/**
 * PUB-06: one board paper section in printed order (keyset on (sortKey, id)), each question with its "Appeared in"
 * list. A page never splits a StimulusGroup block: if the page boundary falls inside a block, the page is extended
 * to the block's last public question. `null` = the paper has no published section at all (404); a paper with
 * published questions in another section only gets an empty page (the tabs lead to the other section).
 */
export async function loadBoardPaperPage(
  db: Db,
  input: BoardPaperInput,
): Promise<BoardPaperPageDTO | null> {
  const limit = clampPageSize(input.limit);
  let after: { sortKey: number; id: string } | null = null;
  if (input.cursor !== undefined) {
    const c = boardCursor.safeParse(input.cursor);
    if (!c.success) return null;
    const [k, id] = c.data.split(':') as [string, string];
    after = { sortKey: Number(k), id };
  }
  const body = await findBoardBody(db, input.bodySlug);
  if (!body) return null;
  const single = input.paperSlug === SINGLE_PAPER_SLUG;
  const sources = await db.examSource.findMany({
    where: boardSourceWhere({
      examBody: boardBodyWhere(input.bodySlug),
      examYear: input.year,
      subject: { ...activeSubject, slug: input.subjectSlug },
      ...paperWhere(input.paperSlug),
    }),
    select: {
      id: true,
      section: true,
      expectedQuestionCount: true,
      subject: { select: { slug: true, nameBn: true } },
      paper: { select: { nameBn: true } },
      _count: { select: { appearances: { where: publicAppearance } } },
    },
    orderBy: { id: 'asc' },
    take: 10,
  });
  const first = sources[0];
  if (!first) return null;
  const bySection = new Map<Section, (typeof sources)[number]>();
  for (const s of sources) if (!bySection.has(s.section)) bySection.set(s.section, s);
  const head = {
    body,
    year: input.year,
    subject: first.subject,
    paper: {
      slug: single ? SINGLE_PAPER_SLUG : input.paperSlug,
      nameBn: first.paper?.nameBn ?? '',
      isSingle: single,
    },
    section: input.section,
    sections: bySectionOrder(
      [...bySection.values()].map((s) => ({ section: s.section, count: s._count.appearances })),
    ),
  };
  const source = bySection.get(input.section);
  if (!source)
    return boardPaperPageSchema.parse({
      ...head,
      availableCount: 0,
      expectedCount: null,
      items: [],
      nextCursor: null,
    });

  const select = {
    id: true,
    questionId: true,
    sortKey: true,
    questionNumberLabel: true,
    marks: true,
    question: { select: { ...publicQuestionSelect, stimulusGroupId: true } },
  } as const satisfies Prisma.QuestionAppearanceSelect;
  const where = (
    a: { sortKey: number; id: string } | null,
  ): Prisma.QuestionAppearanceWhereInput => ({
    examSourceId: source.id,
    ...publicAppearance,
    ...(a
      ? { OR: [{ sortKey: { gt: a.sortKey } }, { sortKey: a.sortKey, id: { gt: a.id } }] }
      : {}),
  });
  const order = [{ sortKey: 'asc' }, { id: 'asc' }] as const;

  const rows = await db.questionAppearance.findMany({
    where: where(after),
    select,
    orderBy: [...order],
    take: limit + 1,
  });
  let hasMore = rows.length > limit;
  const page = rows.slice(0, limit);

  // Keep the passage block whole: pull the rest of the last question's block onto this page.
  const last = page[page.length - 1];
  const groupId = last?.question.stimulusGroupId ?? null;
  if (last && groupId) {
    const rest = await db.questionAppearance.findMany({
      where: {
        ...where({ sortKey: last.sortKey, id: last.id }),
        question: { ...PUBLIC_QUESTION_WHERE, stimulusGroupId: groupId },
      },
      select,
      orderBy: [...order],
      take: 20,
    });
    if (rest.length > 0) {
      page.push(...rest);
      const end = page[page.length - 1];
      hasMore =
        end !== undefined &&
        (await db.questionAppearance.count({
          where: where({ sortKey: end.sortKey, id: end.id }),
          take: 1,
        })) > 0;
    }
  }

  const appearancesOf = await appearancesFor(db, [...new Set(page.map((a) => a.questionId))]);

  const items = page.flatMap((a) => {
    const dto = toPublicQuestionDTO(a.question);
    return dto
      ? [
          {
            questionNumberLabel: a.questionNumberLabel,
            sortKey: a.sortKey,
            marks: a.marks === null ? null : Number(a.marks),
            question: dto,
            appearances: appearancesOf.get(a.questionId) ?? [],
          },
        ]
      : [];
  });
  const tail = page[page.length - 1];
  return boardPaperPageSchema.parse({
    ...head,
    availableCount: source._count.appearances,
    expectedCount: source.expectedQuestionCount,
    items,
    nextCursor: hasMore && tail ? `${tail.sortKey}:${tail.id}` : null,
  });
}

// ───────── HSC academic flow (PRD C.2) ─────────

const hscSubjectWhere = (slug?: string): Prisma.SubjectWhereInput => ({
  ...activeSubject,
  curriculumVersion: { status: 'ACTIVE', level: { status: 'ACTIVE', slug: HSC_LEVEL_SLUG } },
  ...(slug === undefined ? {} : { slug }),
});

type CountScope = 'subject' | 'paper' | 'chapter' | 'topic';

/**
 * Distinct publicly visible questions per node (published only, PRD C.2). A question mapped to two chapters of
 * one paper counts once for that paper. SQL because Prisma cannot count distinct across the mapping join.
 */
export async function publicQuestionCounts(
  db: Db,
  scope: CountScope,
  ids: string[],
): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  let rows: { id: string; n: bigint }[];
  switch (scope) {
    case 'topic':
      rows = await db.$queryRaw`
        SELECT m."topicId"::text AS id, count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        WHERE m."topicId" = ANY(${ids}::uuid[]) AND q.status = 'PUBLISHED' AND q."isSample" = false
          AND q."examOnly" = false AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
        GROUP BY 1`;
      break;
    case 'chapter':
      rows = await db.$queryRaw`
        SELECT m."chapterId"::text AS id, count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        WHERE m."chapterId" = ANY(${ids}::uuid[]) AND q.status = 'PUBLISHED' AND q."isSample" = false
          AND q."examOnly" = false AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
        GROUP BY 1`;
      break;
    case 'paper':
      rows = await db.$queryRaw`
        SELECT c."paperId"::text AS id, count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        JOIN "Chapter" c ON c.id = m."chapterId" AND c.status = 'ACTIVE'
        WHERE c."paperId" = ANY(${ids}::uuid[]) AND q.status = 'PUBLISHED' AND q."isSample" = false
          AND q."examOnly" = false AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
        GROUP BY 1`;
      break;
    case 'subject':
      rows = await db.$queryRaw`
        SELECT p."subjectId"::text AS id, count(DISTINCT m."questionId") AS n
        FROM "QuestionAcademicMapping" m JOIN "Question" q ON q.id = m."questionId"
        JOIN "Chapter" c ON c.id = m."chapterId" AND c.status = 'ACTIVE'
        JOIN "Paper" p ON p.id = c."paperId" AND p.status = 'ACTIVE'
        WHERE p."subjectId" = ANY(${ids}::uuid[]) AND q.status = 'PUBLISHED' AND q."isSample" = false
          AND q."examOnly" = false AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
        GROUP BY 1`;
      break;
  }
  return new Map(rows.map((r) => [r.id, Number(r.n)]));
}

export async function listHscSubjects(db: Db) {
  const subjects = await db.subject.findMany({
    where: hscSubjectWhere(),
    select: { id: true, slug: true, nameBn: true, nameEn: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    take: 100,
  });
  const counts = await publicQuestionCounts(
    db,
    'subject',
    subjects.map((s) => s.id),
  );
  return hscSubjectListSchema.parse({
    items: subjects.map(({ id, ...s }) => ({ ...s, questionCount: counts.get(id) ?? 0 })),
  });
}

/**
 * The paper segment of an /hsc URL (PRD K.7), as on board pages: `single` is a subject's one paper (paperNo 0,
 * e.g. ICT), any other slug a numbered paper, so `/hsc/ict/<paper slug>` never duplicates `/hsc/ict/single`.
 */
const hscPaperWhere = (paperSlug: string): Prisma.PaperWhereInput =>
  paperSlug === SINGLE_PAPER_SLUG ? { paperNo: 0 } : { slug: paperSlug, paperNo: { not: 0 } };
const hscPaperSlug = (p: { slug: string; paperNo: number }) =>
  p.paperNo === 0 ? SINGLE_PAPER_SLUG : p.slug;

export async function listHscPapers(db: Db, subjectSlug: string) {
  const subject = await db.subject.findFirst({
    where: hscSubjectWhere(subjectSlug),
    select: {
      id: true,
      slug: true,
      nameBn: true,
      papers: {
        where: { status: 'ACTIVE' },
        select: { id: true, slug: true, paperNo: true, nameBn: true, nameEn: true },
        orderBy: [{ sortOrder: 'asc' }, { paperNo: 'asc' }],
        take: 10,
      },
    },
    orderBy: { id: 'asc' },
  });
  if (!subject) return null;
  const counts = await publicQuestionCounts(
    db,
    'paper',
    subject.papers.map((p) => p.id),
  );
  return hscPapersOut(subject, counts);
}

function hscPapersOut(
  subject: {
    slug: string;
    nameBn: string;
    papers: { id: string; slug: string; paperNo: number; nameBn: string; nameEn: string }[];
  },
  counts: Map<string, number>,
) {
  return hscPaperListSchema.parse({
    subject: { slug: subject.slug, nameBn: subject.nameBn },
    items: subject.papers.map(({ id, paperNo, ...p }) => ({
      ...p,
      slug: hscPaperSlug({ slug: p.slug, paperNo }),
      questionCount: counts.get(id) ?? 0,
    })),
  });
}

async function findHscPaper(db: Db, subjectSlug: string, paperSlug: string) {
  return db.paper.findFirst({
    where: { ...hscPaperWhere(paperSlug), status: 'ACTIVE', subject: hscSubjectWhere(subjectSlug) },
    select: {
      id: true,
      slug: true,
      paperNo: true,
      nameBn: true,
      subject: { select: { slug: true, nameBn: true } },
    },
    orderBy: { id: 'asc' },
  });
}

/** Chapters with published question counts. A chapter with zero questions stays listed (empty state, C.2). */
export async function listHscChapters(db: Db, subjectSlug: string, paperSlug: string) {
  const paper = await findHscPaper(db, subjectSlug, paperSlug);
  if (!paper) return null;
  const chapters = await db.chapter.findMany({
    where: { paperId: paper.id, status: 'ACTIVE' },
    select: { id: true, slug: true, chapterNo: true, nameBn: true, nameEn: true },
    orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
    take: 60,
  });
  const counts = await publicQuestionCounts(
    db,
    'chapter',
    chapters.map((c) => c.id),
  );
  return hscChapterListSchema.parse({
    subject: paper.subject,
    paper: { slug: hscPaperSlug(paper), nameBn: paper.nameBn },
    items: chapters.map(({ id, ...c }) => ({ ...c, questionCount: counts.get(id) ?? 0 })),
  });
}

/**
 * The whole HSC subject → paper → chapter tree with published counts, for the practice picker (STU-01). Bounded by
 * the same caps as the browse lists (100 subjects, 10 papers, 60 chapters). Chapter ids stay in for progress queries;
 * callers strip them before anything leaves the server.
 */
export async function listHscTree(db: Db) {
  const subjects = await db.subject.findMany({
    where: hscSubjectWhere(),
    select: {
      id: true,
      slug: true,
      nameBn: true,
      papers: {
        where: { status: 'ACTIVE' },
        select: {
          slug: true,
          paperNo: true,
          nameBn: true,
          chapters: {
            where: { status: 'ACTIVE' },
            select: { id: true, slug: true, chapterNo: true, nameBn: true },
            orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
            take: 60,
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { paperNo: 'asc' }],
        take: 10,
      },
    },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    take: 100,
  });
  const chapterIds = subjects.flatMap((s) => s.papers.flatMap((p) => p.chapters.map((c) => c.id)));
  const [subjectCounts, chapterCounts] = await Promise.all([
    publicQuestionCounts(
      db,
      'subject',
      subjects.map((s) => s.id),
    ),
    publicQuestionCounts(db, 'chapter', chapterIds),
  ]);
  return subjects.map((s) => ({
    id: s.id,
    slug: s.slug,
    nameBn: s.nameBn,
    questionCount: subjectCounts.get(s.id) ?? 0,
    papers: s.papers.map((p) => ({
      slug: hscPaperSlug(p),
      nameBn: p.nameBn,
      isSingle: p.paperNo === 0,
      chapters: p.chapters.map((c) => ({ ...c, questionCount: chapterCounts.get(c.id) ?? 0 })),
    })),
  }));
}

async function findHscChapter(db: Db, subjectSlug: string, paperSlug: string, chapterSlug: string) {
  return db.chapter.findFirst({
    where: {
      slug: chapterSlug,
      status: 'ACTIVE',
      paper: {
        ...hscPaperWhere(paperSlug),
        status: 'ACTIVE',
        subject: hscSubjectWhere(subjectSlug),
      },
    },
    select: {
      id: true,
      slug: true,
      nameBn: true,
      freePreviewPercent: true,
      paper: {
        select: {
          slug: true,
          paperNo: true,
          nameBn: true,
          subject: { select: { slug: true, nameBn: true } },
        },
      },
    },
    orderBy: { id: 'asc' },
  });
}

/**
 * The chapter (and optional topic) of an /hsc URL, for chapter and topic practice. `null` = no such active node.
 */
export async function resolveHscScope(
  db: Db,
  input: { subjectSlug: string; paperSlug: string; chapterSlug: string; topicSlug?: string },
): Promise<{
  chapterId: string;
  topicId: string | null;
  freePreviewPercent: number | null;
  subject: { slug: string; nameBn: string };
  paper: { slug: string; nameBn: string };
  chapter: { slug: string; nameBn: string };
  topic: { slug: string; nameBn: string } | null;
} | null> {
  const chapter = await findHscChapter(db, input.subjectSlug, input.paperSlug, input.chapterSlug);
  if (!chapter) return null;
  let topic: { id: string; slug: string; nameBn: string } | null = null;
  if (input.topicSlug !== undefined) {
    topic = await db.topic.findFirst({
      where: { chapterId: chapter.id, slug: input.topicSlug, status: 'ACTIVE' },
      select: { id: true, slug: true, nameBn: true },
    });
    if (!topic) return null;
  }
  return {
    chapterId: chapter.id,
    topicId: topic?.id ?? null,
    freePreviewPercent: chapter.freePreviewPercent,
    subject: chapter.paper.subject,
    paper: { slug: hscPaperSlug(chapter.paper), nameBn: chapter.paper.nameBn },
    chapter: { slug: chapter.slug, nameBn: chapter.nameBn },
    topic: topic ? { slug: topic.slug, nameBn: topic.nameBn } : null,
  };
}

export interface SearchScopeInput {
  subject?: string | undefined;
  paper?: string | undefined;
  chapter?: string | undefined;
  topic?: string | undefined;
  board?: string | undefined;
}

/** A named node of the search scope (ids stay on the server; names feed the filter pills). */
interface ScopeNode {
  id: string;
  slug: string;
  nameBn: string;
}

export interface SearchScope {
  subject: ScopeNode | null;
  paper: (ScopeNode & { chapterIds: string[] }) | null;
  chapter: ScopeNode | null;
  topic: ScopeNode | null;
  board: (ScopeNode & { isAllBoards: boolean }) | null;
}

/**
 * The search filters' academic and board nodes (PRD C.5), ACTIVE only and resolved down the hierarchy (a slug is
 * unique only inside its parent: paper needs subject, chapter needs paper, topic needs chapter). `null` = a named
 * node does not exist, so nothing can match.
 */
export async function resolveSearchScope(
  db: Db,
  input: SearchScopeInput,
): Promise<SearchScope | null> {
  const out: SearchScope = { subject: null, paper: null, chapter: null, topic: null, board: null };
  if (input.subject !== undefined) {
    const s = await db.subject.findFirst({
      where: hscSubjectWhere(input.subject),
      select: { id: true, slug: true, nameBn: true },
      orderBy: { id: 'asc' },
    });
    if (!s) return null;
    out.subject = s;
  }
  if (input.paper !== undefined && input.subject !== undefined) {
    const p = await findHscPaper(db, input.subject, input.paper);
    if (!p) return null;
    const chapters = await db.chapter.findMany({
      where: { paperId: p.id, status: 'ACTIVE' },
      select: { id: true },
      take: 60,
    });
    out.paper = {
      id: p.id,
      slug: hscPaperSlug(p),
      nameBn: p.nameBn,
      chapterIds: chapters.map((c) => c.id),
    };
  }
  if (input.chapter !== undefined && input.subject !== undefined && input.paper !== undefined) {
    const c = await findHscChapter(db, input.subject, input.paper, input.chapter);
    if (!c) return null;
    out.chapter = { id: c.id, slug: c.slug, nameBn: c.nameBn };
    if (input.topic !== undefined) {
      const t = await db.topic.findFirst({
        where: { chapterId: c.id, slug: input.topic, status: 'ACTIVE' },
        select: { id: true, slug: true, nameBn: true },
      });
      if (!t) return null;
      out.topic = t;
    }
  }
  if (input.board !== undefined) {
    const b = await db.examBody.findFirst({
      where: { slug: input.board, status: 'ACTIVE' },
      select: { id: true, slug: true, nameBn: true, code: true },
    });
    if (!b) return null;
    out.board = {
      id: b.id,
      slug: b.slug,
      nameBn: b.nameBn,
      isAllBoards: b.code === ALL_BOARDS_CODE,
    };
  }
  return out;
}

/**
 * OV-08 filter choices for `/search`: the active HSC tree (names and slugs only), the selected chapter's টাইপ list,
 * boards that have published papers, and the span of board-paper years. No question data.
 */
export async function loadSearchFacets(
  db: Db,
  p: { subject?: string; paper?: string; chapter?: string },
): Promise<SearchFacetsDTO> {
  const [tree, topics, boards, years] = await Promise.all([
    listHscTree(db),
    p.subject && p.paper && p.chapter
      ? listHscTopics(db, p.subject, p.paper, p.chapter)
      : Promise.resolve(null),
    listBoards(db),
    db.examSource.aggregate({
      where: boardSourceWhere(),
      _min: { examYear: true },
      _max: { examYear: true },
    }),
  ]);
  const min = years._min?.examYear ?? null;
  const max = years._max?.examYear ?? null;
  return searchFacetsSchema.parse({
    subjects: tree.map((s) => ({
      slug: s.slug,
      nameBn: s.nameBn,
      papers: s.papers.map((pp) => ({
        slug: pp.slug,
        nameBn: pp.nameBn,
        isSingle: pp.isSingle,
        chapters: pp.chapters.map((c) => ({
          slug: c.slug,
          nameBn: c.nameBn,
          chapterNo: c.chapterNo,
        })),
      })),
    })),
    topics: (topics?.items ?? []).map((t) => ({ slug: t.slug, nameBn: t.nameBn })),
    boards: boards.items.map((b) => ({ slug: b.slug, nameBn: b.nameBn })),
    years: min !== null && max !== null ? { min, max } : null,
  });
}

export async function listHscTopics(
  db: Db,
  subjectSlug: string,
  paperSlug: string,
  chapterSlug: string,
) {
  const chapter = await findHscChapter(db, subjectSlug, paperSlug, chapterSlug);
  if (!chapter) return null;
  const topics = await db.topic.findMany({
    where: { chapterId: chapter.id, status: 'ACTIVE' },
    select: { id: true, slug: true, nameBn: true, nameEn: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    take: 100,
  });
  const [topicCounts, chapterCounts] = await Promise.all([
    publicQuestionCounts(
      db,
      'topic',
      topics.map((t) => t.id),
    ),
    publicQuestionCounts(db, 'chapter', [chapter.id]),
  ]);
  return hscTopicListSchema.parse({
    subject: chapter.paper.subject,
    paper: { slug: hscPaperSlug(chapter.paper), nameBn: chapter.paper.nameBn },
    chapter: {
      slug: chapter.slug,
      nameBn: chapter.nameBn,
      questionCount: chapterCounts.get(chapter.id) ?? 0,
    },
    items: topics.map(({ id, ...t }) => ({ ...t, questionCount: topicCounts.get(id) ?? 0 })),
  });
}

export interface ChapterQuestionsInput {
  subjectSlug: string;
  paperSlug: string;
  chapterSlug: string;
  topicSlug?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
  /**
   * `free` (default, so a caller that forgets it is gated): the guest / Free student view, cut at the chapter's free
   * preview (P2-S10a). `full`: Premium students and staff, decided by the caller from the database, never from a cache.
   */
  view?: 'free' | 'full' | undefined;
}

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

/**
 * Questions of a chapter (or one of its topics), keyset on the UUIDv7 question id (creation order). A question
 * mapped twice to the chapter appears once. A page never splits a StimulusGroup block. `null` = no such node.
 * In the `free` view the list stops at the chapter's free preview and `locked` says how many questions of this list
 * are beyond it (and the cursor a Premium student resumes from).
 */
export async function loadChapterQuestions(
  db: Db,
  input: ChapterQuestionsInput,
): Promise<ChapterQuestionPageDTO | null> {
  const chapter = await findHscChapter(db, input.subjectSlug, input.paperSlug, input.chapterSlug);
  if (!chapter) return null;
  let topicId: string | undefined;
  if (input.topicSlug !== undefined) {
    const t = await db.topic.findFirst({
      where: { chapterId: chapter.id, slug: input.topicSlug, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!t) return null;
    topicId = t.id;
  }
  let afterId: string | undefined;
  if (input.cursor !== undefined) {
    const c = idCursor.safeParse(input.cursor);
    if (!c.success) return null;
    afterId = c.data;
  }
  const limit = clampPageSize(input.limit);
  const select = {
    id: true,
    stimulusGroupId: true,
    ...publicQuestionSelect,
  } as const satisfies Prisma.QuestionSelect;
  const base: Prisma.QuestionWhereInput = {
    ...PUBLIC_QUESTION_WHERE,
    mappings: { some: { chapterId: chapter.id, ...(topicId ? { topicId } : {}) } },
  };
  const cut =
    (input.view ?? 'free') === 'full'
      ? null
      : await chapterPreviewCutoff(db, chapter, await readDefaultPreviewPercent(db));
  const cutoffId = cut?.gated ? cut.cutoffId : null;
  /** The id window of the list: after the cursor, and never past the free preview. */
  const window = (after?: string): Prisma.QuestionWhereInput =>
    after || cutoffId
      ? { id: { ...(after ? { gt: after } : {}), ...(cutoffId ? { lte: cutoffId } : {}) } }
      : {};
  const rows = await db.question.findMany({
    where: { ...base, ...window(afterId) },
    select,
    orderBy: { id: 'asc' },
    take: limit + 1,
  });
  let hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  if (last?.stimulusGroupId) {
    const rest = await db.question.findMany({
      where: { ...base, ...window(last.id), stimulusGroupId: last.stimulusGroupId },
      select,
      orderBy: { id: 'asc' },
      take: 20,
    });
    if (rest.length > 0) {
      page.push(...rest);
      const end = page[page.length - 1];
      hasMore =
        end !== undefined &&
        (await db.question.count({ where: { ...base, ...window(end.id) }, take: 1 })) > 0;
    }
  }
  const items = page
    .map((q) => toPublicQuestionDTO(q))
    .filter((q): q is PublicQuestionDTO => q !== null);
  const tail = page[page.length - 1];
  let locked: { remaining: number; resumeCursor: string } | null = null;
  if (cutoffId && !hasMore) {
    const remaining = await db.question.count({ where: { ...base, id: { gt: cutoffId } } });
    if (remaining > 0) locked = { remaining, resumeCursor: tail?.id ?? afterId ?? NIL_UUID };
  }
  return chapterQuestionPageSchema.parse({
    items,
    nextCursor: hasMore && tail ? tail.id : null,
    ...(locked ? { locked } : {}),
  });
}

// ───────── Variations (PRD C.4, D.4.1) ─────────

/**
 * Other published members of each question's ACTIVE family, by question id. A family shows only with two or more
 * published members (D.4.1), so a question whose family has no other visible member gets nothing (no tab, C.4).
 * Public selects only: code, type, variant label, stem lead.
 */
export async function loadVariations(
  db: Db,
  questionIds: string[],
): Promise<Map<string, VariationDTO[]>> {
  const out = new Map<string, VariationDTO[]>();
  if (questionIds.length === 0) return out;
  const own = await db.familyMember.findMany({
    where: { questionId: { in: questionIds }, family: { status: 'ACTIVE' } },
    select: { questionId: true, familyId: true },
    take: questionIds.length,
  });
  if (own.length === 0) return out;
  const familyIds = [...new Set(own.map((m) => m.familyId))];
  const members = await db.familyMember.findMany({
    where: { familyId: { in: familyIds }, question: PUBLIC_QUESTION_WHERE },
    select: {
      familyId: true,
      questionId: true,
      variantType: true,
      question: {
        select: { publicCode: true, type: true, currentVersion: { select: { stemSource: true } } },
      },
    },
    orderBy: [{ familyId: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    take: familyIds.length * (VARIATIONS_MAX + 1),
  });
  for (const m of own) {
    const others = members.filter(
      (x) => x.familyId === m.familyId && x.questionId !== m.questionId,
    );
    const self = members.some((x) => x.familyId === m.familyId && x.questionId === m.questionId);
    if (!self || others.length === 0) continue;
    out.set(
      m.questionId,
      others.slice(0, VARIATIONS_MAX).map((x) =>
        variationSchema.parse({
          publicCode: x.question.publicCode,
          type: x.question.type,
          variantType: x.variantType,
          excerpt: stemExcerpt(x.question.currentVersion?.stemSource ?? '', VARIATION_EXCERPT_MAX),
        }),
      ),
    );
  }
  return out;
}

const VARIATION_EXCERPT_MAX = 120;

// ───────── Single question (/q/[publicCode]) ─────────

/** The stem's markdown source, for the page description (OpenGraph). Null when not publicly visible. */
export async function loadPublicStemSource(db: Db, publicCode: string): Promise<string | null> {
  const q = await db.question.findFirst({
    where: { publicCode, ...PUBLIC_QUESTION_WHERE },
    select: { currentVersion: { select: { stemSource: true } } },
  });
  return q?.currentVersion?.stemSource ?? null;
}

/** Null when the question is unpublished, a sample, examOnly, teacher-private, or unknown. */
export async function loadPublicQuestion(
  db: Db,
  publicCode: string,
): Promise<QuestionPageDTO | null> {
  const q = await db.question.findFirst({
    where: { publicCode, ...PUBLIC_QUESTION_WHERE },
    select: {
      id: true,
      stimulusGroupId: true,
      ...publicQuestionSelect,
      appearances: {
        where: { examSource: { status: 'ACTIVE', examBody: { status: 'ACTIVE' } } },
        select: appearanceSelect,
        orderBy: [{ examSource: { examYear: 'desc' } }, { id: 'asc' }],
        take: 100,
      },
      mappings: {
        where: { isPrimary: true, chapter: { status: 'ACTIVE' } },
        select: {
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
        },
        take: 1,
      },
    },
  });
  if (!q) return null;
  const dto = toPublicQuestionDTO(q);
  if (!dto) return null;

  const siblings = q.stimulusGroupId
    ? await db.question.findMany({
        where: { ...PUBLIC_QUESTION_WHERE, stimulusGroupId: q.stimulusGroupId, id: { not: q.id } },
        select: { publicCode: true, stimulusOrder: true },
        orderBy: { stimulusOrder: 'asc' },
        take: 20,
      })
    : [];
  const ch = q.mappings[0]?.chapter;
  const variations = (await loadVariations(db, [q.id])).get(q.id) ?? [];
  return questionPageSchema.parse({
    variations,
    question: dto,
    appearances: q.appearances.map(toAppearanceDTO),
    stimulusSiblings: siblings.flatMap((s) =>
      s.stimulusOrder === null
        ? []
        : [{ publicCode: s.publicCode, stimulusOrder: s.stimulusOrder }],
    ),
    chapter: ch
      ? {
          subjectSlug: ch.paper.subject.slug,
          subjectNameBn: ch.paper.subject.nameBn,
          // a one-paper subject (paperNo 0) uses `single` in URLs, as appearances do (PRD K.7)
          paperSlug: ch.paper.paperNo === 0 ? SINGLE_PAPER_SLUG : ch.paper.slug,
          paperNameBn: ch.paper.nameBn,
          chapterSlug: ch.slug,
          chapterNameBn: ch.nameBn,
        }
      : null,
  });
}
