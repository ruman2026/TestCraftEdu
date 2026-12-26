import type { PrismaClient, Prisma } from '@hsc/db';
import { z } from 'zod';
import { fmt, formatCount, type Dict } from '@/i18n';
import type {
  ChapterQuestionPageDTO,
  HscChapterListDTO,
  HscChapterPageDTO,
  HscPaperListDTO,
} from '@/dto/public/questions';
import { authorize } from './auth/authorize';
import type { BoardHead } from './board-pages';
import { HSC_FIRST_PAGE, cleanTopicName, hscCrumbs, hscHref, hscPaperName } from './hsc-nav';
import {
  PUBLIC_PAGE_MAX,
  listHscChapters,
  listHscPapers,
  listHscSubjects,
  listHscTopics,
  loadChapterQuestions,
} from './public-browse';

// Server side of the HSC chapter flow PUB-08…PUB-12 (PRD C.2, K.5, K.7). Every loader authorizes first (public
// content: guests allowed), then validates the route params, then reads through the public DTOs only (no answer
// tables). `null` = not a public page (404). Heads reuse the board pages' metadata/JSON-LD builders.

type Db = PrismaClient | Prisma.TransactionClient;

const slugParam = z.string().regex(/^[a-z0-9-]{1,64}$/);
const canBrowse = () => authorize(null, 'content.browse').ok;

export interface HscParams {
  subject: string;
  paper: string;
  chapter: string;
  topic?: string;
}

function parseParams(raw: HscParams): Required<Omit<HscParams, 'topic'>> & { topic?: string } {
  return z
    .object({
      subject: slugParam,
      paper: slugParam,
      chapter: slugParam,
      topic: slugParam.optional(),
    })
    .strict()
    .parse(raw);
}

export async function loadHscSubjectsPage(db: Db) {
  if (!canBrowse()) return null;
  return listHscSubjects(db);
}

export async function loadHscPapersPage(db: Db, raw: { subject: string }) {
  if (!canBrowse()) return null;
  const subject = slugParam.safeParse(raw.subject);
  return subject.success ? listHscPapers(db, subject.data) : null;
}

export async function loadHscChaptersPage(db: Db, raw: { subject: string; paper: string }) {
  if (!canBrowse()) return null;
  const subject = slugParam.safeParse(raw.subject);
  const paper = slugParam.safeParse(raw.paper);
  return subject.success && paper.success ? listHscChapters(db, subject.data, paper.data) : null;
}

/** PUB-11 (no topic) or PUB-12: names, topic chips, count and the first 10 public stems. */
export async function loadHscChapterPage(
  db: Db,
  raw: HscParams,
): Promise<HscChapterPageDTO | null> {
  if (!canBrowse()) return null;
  let p: ReturnType<typeof parseParams>;
  try {
    p = parseParams(raw);
  } catch {
    return null;
  }
  const tree = await listHscTopics(db, p.subject, p.paper, p.chapter);
  if (!tree) return null;
  const topic = p.topic === undefined ? null : (tree.items.find((t) => t.slug === p.topic) ?? null);
  if (p.topic !== undefined && !topic) return null;
  const first = await loadChapterQuestions(db, {
    subjectSlug: p.subject,
    paperSlug: p.paper,
    chapterSlug: p.chapter,
    topicSlug: p.topic,
    limit: HSC_FIRST_PAGE,
  });
  if (!first) return null;
  return {
    subject: tree.subject,
    paper: tree.paper,
    chapter: tree.chapter,
    topics: tree.items,
    topic,
    items: first.items,
    nextCursor: first.nextCursor,
    locked: first.locked ?? null,
  };
}

/** "আরও দেখাও" on PUB-11/PUB-12 (PRD L.3: keyset, public page size 20). */
export async function loadHscChapterMore(
  db: Db,
  raw: HscParams,
  cursor: string,
  view: 'free' | 'full' = 'free',
): Promise<ChapterQuestionPageDTO | null> {
  if (!canBrowse()) return null;
  let p: ReturnType<typeof parseParams>;
  try {
    p = parseParams(raw);
  } catch {
    return null;
  }
  return loadChapterQuestions(db, {
    subjectSlug: p.subject,
    paperSlug: p.paper,
    chapterSlug: p.chapter,
    topicSlug: p.topic,
    cursor,
    limit: PUBLIC_PAGE_MAX,
    view,
  });
}

// ───────── Head: title, description, canonical path, breadcrumbs ─────────

export function hscSubjectsHead(t: Dict): BoardHead {
  const s = t.student;
  return {
    title: s.hsc.title,
    description: s.hsc.subjectsDescription,
    path: hscHref.subjects,
    crumbs: hscCrumbs({}, s),
    index: true,
  };
}

export function hscPapersHead(d: HscPaperListDTO, t: Dict): BoardHead {
  const s = t.student;
  return {
    title: d.subject.nameBn,
    description: fmt(s.hsc.papersDescription, { subject: d.subject.nameBn }),
    path: hscHref.papers(d.subject.slug),
    crumbs: hscCrumbs({ subject: d.subject }, s),
    index: true,
  };
}

export function hscChaptersHead(d: HscChapterListDTO, t: Dict): BoardHead {
  const s = t.student;
  const paper = hscPaperName(d.subject, d.paper, s);
  return {
    title: paper,
    description: fmt(s.hsc.chaptersDescription, { paper }),
    path: hscHref.chapters(d.subject.slug, d.paper.slug),
    crumbs: hscCrumbs({ subject: d.subject, paper: d.paper }, s),
    index: true,
  };
}

/** PUB-11 / PUB-12. An empty chapter or topic renders its honest empty state but is not indexed. */
export function hscChapterHead(d: HscChapterPageDTO, t: Dict): BoardHead {
  const s = t.student;
  const paper = hscPaperName(d.subject, d.paper, s);
  const topic = d.topic;
  const topicName = topic ? cleanTopicName(topic.nameBn) : '';
  const n = formatCount(topic ? topic.questionCount : d.chapter.questionCount, 'bn');
  return {
    title: topic ? `${topicName} · ${d.chapter.nameBn}` : `${d.chapter.nameBn} · ${paper}`,
    description: topic
      ? fmt(s.hsc.topicDescription, { paper, chapter: d.chapter.nameBn, topic: topicName, n })
      : fmt(s.hsc.chapterDescription, { paper, chapter: d.chapter.nameBn, n }),
    path: topic
      ? hscHref.topic(d.subject.slug, d.paper.slug, d.chapter.slug, topic.slug)
      : hscHref.chapter(d.subject.slug, d.paper.slug, d.chapter.slug),
    crumbs: hscCrumbs(
      { subject: d.subject, paper: d.paper, chapter: d.chapter, topic: topic ?? undefined },
      s,
    ),
    index: d.items.length > 0,
  };
}
