import type { Metadata } from 'next';
import type { PrismaClient, Prisma } from '@hsc/db';
import { z } from 'zod';
import { fmt, formatCount, type Dict } from '@/i18n';
import {
  PUBLIC_QUESTION_WHERE,
  type BoardPaperPageDTO,
  type BoardPapersDTO,
  type BoardSubjectsDTO,
  type BoardYearsDTO,
} from '@/dto/public/questions';
import { authorize } from './auth/authorize';
import {
  boardCrumbs,
  boardHref,
  boardName,
  boardYearName,
  paperHeading,
  paperName,
  printedNumber,
  type Crumb,
} from './board-nav';
import {
  listBoardChooser,
  listBoardPapers,
  listBoardSubjects,
  listBoardYears,
  loadBoardPaperPage,
  sectionFromSlug,
} from './public-browse';
import { OG_DESCRIPTION_MAX, jsonLdString, questionPath } from './question-page';
import { stemExcerpt } from './questions/excerpt';

// Server side of the Board Questions flow PUB-02…PUB-06 (PRD C.3, K.5, K.7). Every loader authorizes first (public
// content: guests allowed), then validates the route params, then reads through public-browse (public selects only).
// Pure functions over a db handle, so the N.7 leak test runs exactly what the pages run. Metadata and JSON-LD are
// built from the page DTOs plus, for the Quiz markup, plain-text stems read here on the server: those never enter
// the client props.

type Db = PrismaClient | Prisma.TransactionClient;

const slugParam = z.string().regex(/^[a-z0-9-]{1,64}$/);
const yearParam = z
  .string()
  .regex(/^\d{4}$/)
  .transform(Number)
  .pipe(z.number().int().min(1990).max(2100));

const canBrowse = () => authorize(null, 'content.browse').ok;

export async function loadBoardChooserPage(db: Db) {
  if (!canBrowse()) return null;
  return listBoardChooser(db);
}

export async function loadBoardYearsPage(db: Db, raw: { body: string }) {
  if (!canBrowse()) return null;
  const body = slugParam.safeParse(raw.body);
  return body.success ? listBoardYears(db, body.data) : null;
}

export async function loadBoardSubjectsPage(db: Db, raw: { body: string; year: string }) {
  if (!canBrowse()) return null;
  const body = slugParam.safeParse(raw.body);
  const year = yearParam.safeParse(raw.year);
  return body.success && year.success ? listBoardSubjects(db, body.data, year.data) : null;
}

export async function loadBoardPapersPage(
  db: Db,
  raw: { body: string; year: string; subject: string },
) {
  if (!canBrowse()) return null;
  const body = slugParam.safeParse(raw.body);
  const year = yearParam.safeParse(raw.year);
  const subject = slugParam.safeParse(raw.subject);
  return body.success && year.success && subject.success
    ? listBoardPapers(db, body.data, year.data, subject.data)
    : null;
}

export interface BoardPaperParams {
  body: string;
  year: string;
  subject: string;
  paper: string;
  section: string;
}

/** PUB-06 and its "আরও দেখাও" API. `null` = not a public board paper (404) or a malformed cursor. */
export async function loadBoardPaperSection(
  db: Db,
  raw: BoardPaperParams,
  cursor?: string,
): Promise<BoardPaperPageDTO | null> {
  if (!canBrowse()) return null;
  const body = slugParam.safeParse(raw.body);
  const year = yearParam.safeParse(raw.year);
  const subject = slugParam.safeParse(raw.subject);
  const paper = slugParam.safeParse(raw.paper);
  const section = sectionFromSlug(raw.section);
  if (!body.success || !year.success || !subject.success || !paper.success || !section) return null;
  return loadBoardPaperPage(db, {
    bodySlug: body.data,
    year: year.data,
    subjectSlug: subject.data,
    paperSlug: paper.data,
    section,
    cursor,
  });
}

// ───────── Head: title, description, canonical path, breadcrumbs ─────────

/** Everything a board page puts in <head> and its BreadcrumbList; Bengali (og:locale bn_BD), never a public code. */
export interface BoardHead {
  title: string;
  description: string;
  path: string;
  crumbs: Crumb[];
  /** Empty pages are not indexed (honest empty state, but nothing for a search engine). */
  index: boolean;
}

export function chooserHead(t: Dict): BoardHead {
  const s = t.student;
  return {
    title: s.nav.board,
    description: s.board.chooserDescription,
    path: boardHref.chooser,
    crumbs: boardCrumbs({}, s, 'bn'),
    index: true,
  };
}

export function yearsHead(d: BoardYearsDTO, t: Dict): BoardHead {
  const s = t.student;
  const board = boardName(d.body, s);
  return {
    title: board,
    description: fmt(s.board.yearsDescription, { board }),
    path: boardHref.years(d.body.slug),
    crumbs: boardCrumbs({ body: d.body }, s, 'bn'),
    index: d.items.length > 0,
  };
}

export function subjectsHead(d: BoardSubjectsDTO, t: Dict): BoardHead {
  const s = t.student;
  return {
    title: boardYearName(d.body, d.year, s, 'bn'),
    description: fmt(s.board.subjectsDescription, {
      board: boardName(d.body, s),
      year: formatCount(d.year, 'bn'),
    }),
    path: boardHref.subjects(d.body.slug, d.year),
    crumbs: boardCrumbs({ body: d.body, year: d.year }, s, 'bn'),
    index: d.items.length > 0,
  };
}

export function papersHead(d: BoardPapersDTO, t: Dict): BoardHead {
  const s = t.student;
  const board = boardName(d.body, s);
  const year = formatCount(d.year, 'bn');
  return {
    title: fmt(s.question.titleBoard, { board, year, paper: d.subject.nameBn }),
    description: fmt(s.board.papersDescription, { board, year, subject: d.subject.nameBn }),
    path: boardHref.papers(d.body.slug, d.year, d.subject.slug),
    crumbs: boardCrumbs({ body: d.body, year: d.year, subject: d.subject }, s, 'bn'),
    index: true,
  };
}

export function paperHead(d: BoardPaperPageDTO, t: Dict): BoardHead {
  const s = t.student;
  const ctx = { body: d.body, year: d.year, subjectNameBn: d.subject.nameBn, paper: d.paper };
  const section = s.board.section[d.section];
  return {
    title: `${paperHeading(ctx, s, 'bn')} · ${section}`,
    description: fmt(s.board.paperDescription, {
      board: boardName(d.body, s),
      year: formatCount(d.year, 'bn'),
      paper: paperName(ctx, s),
      n: formatCount(d.availableCount, 'bn'),
      section,
    }),
    path: boardHref.paper(d.body.slug, d.year, d.subject.slug, d.paper.slug, d.section),
    crumbs: boardCrumbs(
      { body: d.body, year: d.year, subject: d.subject, paper: d.paper },
      s,
      'bn',
    ),
    index: d.items.length > 0,
  };
}

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/**
 * K.7 metadata: canonical clean path (query strings are never canonical), OpenGraph in Bengali, no answers. No
 * `og:image` yet: per-page images come from the worker in a later slice, so the card is `summary`.
 */
export function boardMetadata(head: BoardHead, origin: string | null, t: Dict): Metadata {
  const title = `${head.title} · ${t.app.name}`;
  const description = clip(head.description, OG_DESCRIPTION_MAX);
  return {
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    title,
    description,
    alternates: { canonical: head.path },
    openGraph: {
      title,
      description,
      url: head.path,
      type: 'website',
      locale: 'bn_BD',
      siteName: t.app.name,
    },
    twitter: { card: 'summary', title, description },
    ...(head.index ? {} : { robots: { index: false } }),
  };
}

function breadcrumbList(head: BoardHead, abs: (p: string) => string) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: head.crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.label,
      item: abs(c.href ?? head.path),
    })),
  };
}

/** K.5/K.7 BreadcrumbList for PUB-02…PUB-05. */
export function boardJsonLd(head: BoardHead, origin: string | null): string | null {
  if (!origin) return null;
  const abs = (p: string) => new URL(p, origin).toString();
  return jsonLdString({ '@context': 'https://schema.org', ...breadcrumbList(head, abs) });
}

/** Plain-text stems for the Quiz markup (formulas become "…"), publicly visible questions only. Server only. */
export async function loadPaperStems(db: Db, codes: string[]): Promise<Map<string, string>> {
  if (codes.length === 0) return new Map();
  const rows = await db.question.findMany({
    where: { publicCode: { in: codes }, ...PUBLIC_QUESTION_WHERE },
    select: { publicCode: true, currentVersion: { select: { stemSource: true } } },
    take: codes.length,
  });
  return new Map(
    rows.flatMap((r) =>
      r.currentVersion ? [[r.publicCode, stemExcerpt(r.currentVersion.stemSource, 300)]] : [],
    ),
  );
}

/**
 * PUB-06: BreadcrumbList + schema.org `Quiz` of `Question`s (K.7): printed number, plain stem, link to the question
 * page. No `acceptedAnswer`, and no options either (an option list would be `suggestedAnswer`, an answer-shaped
 * field): the options are in the HTML.
 */
export function boardPaperJsonLd(
  d: BoardPaperPageDTO,
  head: BoardHead,
  stems: Map<string, string>,
  origin: string | null,
  t: Dict,
): string | null {
  if (!origin) return null;
  const abs = (p: string) => new URL(p, origin).toString();
  const graph: object[] = [breadcrumbList(head, abs)];
  if (d.items.length > 0)
    graph.push({
      '@type': 'Quiz',
      name: head.title,
      url: abs(head.path),
      inLanguage: 'bn',
      hasPart: d.items.map((i) => ({
        '@type': 'Question',
        name: fmt(t.student.board.questionNo, { n: printedNumber(i.questionNumberLabel, 'bn') }),
        url: abs(questionPath(i.question.publicCode)),
        inLanguage: i.question.language === 'EN' ? 'en' : 'bn',
        ...(i.question.type === 'MCQ' ? { eduQuestionType: 'Multiple choice' } : {}),
        ...(stems.has(i.question.publicCode) ? { text: stems.get(i.question.publicCode) } : {}),
      })),
    });
  return jsonLdString({ '@context': 'https://schema.org', '@graph': graph });
}
