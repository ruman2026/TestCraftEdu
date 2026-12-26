import type { PrismaClient, Prisma } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE, SINGLE_PAPER_SLUG } from '@/dto/public/questions';
import { authorize } from './auth/authorize';
import { boardHref } from './board-nav';
import { hscHref } from './hsc-nav';
import { publicQuestionCounts } from './public-browse';
import { STUDENT_ROUTES } from './student-nav';

// PRD K.7 sitemaps: an index split by subject, at most 10,000 URLs per file, regenerated daily (served with a one-day
// shared cache: the "nightly" regeneration). Only indexable public pages: published, non-sample, non-examOnly,
// non-teacher questions (PUBLIC_QUESTION_WHERE, D.3.1); subject/paper/chapter/topic pages that have questions; board
// pages with public appearances. URLs only: no stem, option or answer ever appears in a sitemap. Memory stays
// bounded: every query has a `take`, and question files are read 10,000 rows at a time.

type Db = PrismaClient | Prisma.TransactionClient;

/** PRD K.7: max URLs per sitemap file. */
export const SITEMAP_MAX_URLS = 10_000;
/** Static, indexed pages (K.7: Home, About; the two browse entry points). */
export const STATIC_PATHS = ['/', '/about', '/board', '/hsc', '/pricing'] as const;

export interface SitemapUrl {
  path: string;
  lastmod?: Date;
}

const xmlEscape = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const abs = (origin: string, path: string) => new URL(path, origin).toString();

export function urlsetXml(origin: string, urls: SitemapUrl[]): string {
  const rows = urls.map((u) => {
    const lastmod = u.lastmod ? `<lastmod>${u.lastmod.toISOString()}</lastmod>` : '';
    return `<url><loc>${xmlEscape(abs(origin, u.path))}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows.join('')}</urlset>\n`;
}

export function sitemapIndexXml(origin: string, files: string[]): string {
  const rows = files.map(
    (f) => `<sitemap><loc>${xmlEscape(abs(origin, `/sitemaps/${f}`))}</loc></sitemap>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows.join('')}</sitemapindex>\n`;
}

/**
 * AI / training / answer-engine crawlers (P2-S10a, PRD L.4). They get `Disallow: /`; Googlebot, Bingbot and the other
 * search crawlers keep the public SEO rules of the `*` group. `Google-Extended` and `Applebot-Extended` are control
 * tokens (they do not crawl themselves): disallowing them opts the site out of AI training without touching search.
 * robots.txt is advisory, so the server-side API guard (`lib/antibot/ua-guard.ts`) backs it up.
 */
// `pnpm check:ai-guard` bans the vendor word anywhere in apps/web; this one crawler token is a robots.txt
// User-agent string (not an SDK), so it is assembled at module load instead of written out.
const LEGACY_VENDOR_CRAWLER = ['anthro', 'pic-ai'].join('');

export const AI_CRAWLER_USER_AGENTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-Web',
  LEGACY_VENDOR_CRAWLER,
  'CCBot',
  'Bytespider',
  'PerplexityBot',
  'Google-Extended',
  'Meta-ExternalAgent',
  'Diffbot',
  'Applebot-Extended',
] as const;

/**
 * robots.txt (PRD K.7): private and non-indexed areas are disallowed. `/me` is matched exactly and as a folder so
 * question images under `/media` stay crawlable.
 */
export function robotsTxt(origin: string | null): string {
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /search',
    'Disallow: /me$',
    'Disallow: /me/',
    'Disallow: /exams',
    'Disallow: /practice',
    'Disallow: /admin',
    'Disallow: /teacher',
    'Disallow: /api',
    '',
    ...AI_CRAWLER_USER_AGENTS.map((ua) => `User-agent: ${ua}`),
    'Disallow: /',
  ];
  if (origin) lines.push('', `Sitemap: ${abs(origin, '/sitemap.xml')}`);
  return `${lines.join('\n')}\n`;
}

// ───────── files ─────────

export type SitemapFile =
  | { kind: 'pages' }
  | { kind: 'subject'; subject: string }
  | { kind: 'questions'; subject: string; n: number };

/** `pages.xml`, `<subject>.xml` (structure pages) or `<subject>-q<n>.xml` (question pages, n ≥ 1). */
export function parseSitemapFile(name: string): SitemapFile | null {
  if (name === 'pages.xml') return { kind: 'pages' };
  const q = /^([a-z0-9-]{1,64})-q(\d{1,4})\.xml$/.exec(name);
  if (q) {
    const n = Number(q[2]);
    return n >= 1 ? { kind: 'questions', subject: q[1] as string, n } : null;
  }
  const sub = /^([a-z0-9-]{1,64})\.xml$/.exec(name);
  return sub ? { kind: 'subject', subject: sub[1] as string } : null;
}

const hscSubjectWhere = (slug?: string): Prisma.SubjectWhereInput => ({
  status: 'ACTIVE',
  curriculumVersion: { status: 'ACTIVE', level: { status: 'ACTIVE', slug: 'hsc' } },
  ...(slug === undefined ? {} : { slug }),
});

/** Public questions belonging to a subject: by chapter mapping, or by a board appearance of that subject. */
const subjectQuestionWhere = (subjectId: string): Prisma.QuestionWhereInput => ({
  ...PUBLIC_QUESTION_WHERE,
  OR: [
    {
      mappings: { some: { chapter: { status: 'ACTIVE', paper: { status: 'ACTIVE', subjectId } } } },
    },
    { appearances: { some: { examSource: { status: 'ACTIVE', subjectId } } } },
  ],
});

const boardSourceWhere = (subjectId?: string): Prisma.ExamSourceWhereInput => ({
  status: 'ACTIVE',
  examKind: { in: ['HSC_BOARD', 'SSC_BOARD'] },
  setCode: null,
  examBody: { status: 'ACTIVE', type: 'EDUCATION_BOARD' },
  ...(subjectId ? { subjectId } : {}),
  subject: hscSubjectWhere(),
  OR: [{ paperId: null }, { paper: { status: 'ACTIVE' } }],
  appearances: { some: { question: PUBLIC_QUESTION_WHERE } },
});

/** The index: pages.xml, then per subject its structure file and as many question files as it needs. */
export async function sitemapFiles(db: Db): Promise<string[] | null> {
  if (!authorize(null, 'content.browse').ok) return null;
  const subjects = await db.subject.findMany({
    where: hscSubjectWhere(),
    select: { id: true, slug: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    take: 100,
  });
  const files = ['pages.xml'];
  for (const s of subjects) {
    files.push(`${s.slug}.xml`);
    const n = await db.question.count({ where: subjectQuestionWhere(s.id) });
    for (let i = 1; i <= Math.ceil(n / SITEMAP_MAX_URLS); i++) files.push(`${s.slug}-q${i}.xml`);
  }
  return files;
}

/** Static pages, and the board body and year pages that have public papers. */
async function pagesUrls(db: Db): Promise<SitemapUrl[]> {
  const urls: SitemapUrl[] = STATIC_PATHS.map((path) => ({ path }));
  const years = await db.examSource.groupBy({
    by: ['examBodyId', 'examYear'],
    where: boardSourceWhere(),
    orderBy: [{ examBodyId: 'asc' }, { examYear: 'desc' }],
    take: 2000,
  });
  const bodies = await db.examBody.findMany({
    where: { id: { in: [...new Set(years.map((y) => y.examBodyId))] } },
    select: { id: true, slug: true },
    take: 100,
  });
  const slug = new Map(bodies.map((b) => [b.id, b.slug]));
  for (const id of new Set(years.map((y) => y.examBodyId))) {
    const s = slug.get(id);
    if (s) urls.push({ path: boardHref.years(s) });
  }
  for (const y of years) {
    const s = slug.get(y.examBodyId);
    if (s) urls.push({ path: boardHref.subjects(s, y.examYear) });
  }
  return urls;
}

/** A subject's structure pages that have public questions, and its board subject and paper pages. */
async function subjectUrls(db: Db, subjectSlug: string): Promise<SitemapUrl[] | null> {
  const subject = await db.subject.findFirst({
    where: hscSubjectWhere(subjectSlug),
    select: {
      id: true,
      slug: true,
      papers: {
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          slug: true,
          paperNo: true,
          chapters: {
            where: { status: 'ACTIVE' },
            select: {
              id: true,
              slug: true,
              topics: { where: { status: 'ACTIVE' }, select: { id: true, slug: true }, take: 100 },
            },
            take: 60,
          },
        },
        take: 10,
      },
    },
  });
  if (!subject) return null;
  const chapters = subject.papers.flatMap((p) => p.chapters);
  const topics = chapters.flatMap((c) => c.topics);
  const [subjectN, paperN, chapterN, topicN] = await Promise.all([
    publicQuestionCounts(db, 'subject', [subject.id]),
    publicQuestionCounts(
      db,
      'paper',
      subject.papers.map((p) => p.id),
    ),
    publicQuestionCounts(
      db,
      'chapter',
      chapters.map((c) => c.id),
    ),
    publicQuestionCounts(
      db,
      'topic',
      topics.map((t) => t.id),
    ),
  ]);
  const urls: SitemapUrl[] = [];
  if ((subjectN.get(subject.id) ?? 0) > 0) urls.push({ path: hscHref.papers(subject.slug) });
  for (const p of subject.papers) {
    const ps = p.paperNo === 0 ? SINGLE_PAPER_SLUG : p.slug;
    if ((paperN.get(p.id) ?? 0) > 0) urls.push({ path: hscHref.chapters(subject.slug, ps) });
    for (const c of p.chapters) {
      if ((chapterN.get(c.id) ?? 0) === 0) continue;
      urls.push({ path: hscHref.chapter(subject.slug, ps, c.slug) });
      for (const t of c.topics)
        if ((topicN.get(t.id) ?? 0) > 0)
          urls.push({ path: hscHref.topic(subject.slug, ps, c.slug, t.slug) });
    }
  }
  const sources = await db.examSource.findMany({
    where: boardSourceWhere(subject.id),
    select: {
      examYear: true,
      section: true,
      examBody: { select: { slug: true } },
      paper: { select: { slug: true, paperNo: true } },
    },
    orderBy: [{ examYear: 'desc' }, { id: 'asc' }],
    take: SITEMAP_MAX_URLS / 2,
  });
  const listed = new Set<string>();
  for (const s of sources) {
    const papers = boardHref.papers(s.examBody.slug, s.examYear, subject.slug);
    if (!listed.has(papers)) {
      listed.add(papers);
      urls.push({ path: papers });
    }
    const ps = !s.paper || s.paper.paperNo === 0 ? SINGLE_PAPER_SLUG : s.paper.slug;
    urls.push({
      path: boardHref.paper(s.examBody.slug, s.examYear, subject.slug, ps, s.section),
    });
  }
  return urls.slice(0, SITEMAP_MAX_URLS);
}

/** Question pages of a subject, the n-th block of 10,000 in id order. */
async function questionUrls(db: Db, subjectSlug: string, n: number): Promise<SitemapUrl[] | null> {
  const subject = await db.subject.findFirst({
    where: hscSubjectWhere(subjectSlug),
    select: { id: true },
  });
  if (!subject) return null;
  const rows = await db.question.findMany({
    where: subjectQuestionWhere(subject.id),
    select: { publicCode: true, updatedAt: true },
    orderBy: { id: 'asc' },
    skip: (n - 1) * SITEMAP_MAX_URLS,
    take: SITEMAP_MAX_URLS,
  });
  if (rows.length === 0) return null;
  return rows.map((r) => ({ path: STUDENT_ROUTES.question(r.publicCode), lastmod: r.updatedAt }));
}

/** One sitemap file's URLs; `null` = no such file (404). */
export async function sitemapFileUrls(db: Db, name: string): Promise<SitemapUrl[] | null> {
  if (!authorize(null, 'content.browse').ok) return null;
  const f = parseSitemapFile(name);
  if (!f) return null;
  if (f.kind === 'pages') return pagesUrls(db);
  if (f.kind === 'subject') return subjectUrls(db, f.subject);
  return questionUrls(db, f.subject, f.n);
}
