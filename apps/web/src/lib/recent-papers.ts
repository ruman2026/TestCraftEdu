import { z } from 'zod';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import { boardHref, paperName } from './board-nav';

// Device-local recent board papers (PRD K.5, DESIGN_SYSTEM §4.4.7): the last few board paper pages opened on this
// device, shown as one-tap chips on Home and `/board`. localStorage only, never sent to the server. What is read
// back is untrusted (another script, an old format, a hand edit), so it is parsed with a strict schema and dropped
// if it does not fit. Names only: no question data.

export const RECENT_KEY = 'tc.recentPapers.v1';
export const RECENT_MAX = 3;

const slug = z.string().regex(/^[a-z0-9-]{1,64}$/);
const name = z.string().max(80);

export const recentPaperSchema = z
  .object({
    body: slug,
    bodyNameBn: name.min(1),
    year: z.number().int().min(1990).max(2100),
    subject: slug,
    subjectNameBn: name.min(1),
    paper: slug,
    paperNameBn: name,
    isSingle: z.boolean(),
    section: z.enum(['MCQ', 'CQ', 'COMBINED']),
  })
  .strict();
export type RecentPaper = z.infer<typeof recentPaperSchema>;

const sameKey = (a: RecentPaper, b: RecentPaper) =>
  a.body === b.body && a.year === b.year && a.subject === b.subject && a.paper === b.paper;

/** Parse stored JSON; anything malformed is dropped (one bad entry never hides the good ones). */
export function parseRecent(raw: string | null): RecentPaper[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: RecentPaper[] = [];
  for (const item of data.slice(0, RECENT_MAX * 2)) {
    const p = recentPaperSchema.safeParse(item);
    if (p.success && !out.some((o) => sameKey(o, p.data))) out.push(p.data);
  }
  return out.slice(0, RECENT_MAX);
}

/** The visited paper first; the same paper (any section) appears once; at most RECENT_MAX. */
export function addRecent(list: RecentPaper[], visit: RecentPaper): RecentPaper[] {
  return [visit, ...list.filter((p) => !sameKey(p, visit))].slice(0, RECENT_MAX);
}

export const recentHref = (p: RecentPaper) =>
  boardHref.paper(p.body, p.year, p.subject, p.paper, p.section);

/** "ঢাকা ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র": real names, the UI language's digits. */
export const recentLabel = (p: RecentPaper, s: Dict['student'], lang: Lang) =>
  fmt(s.board.recentRow, {
    body: p.bodyNameBn,
    year: formatCount(p.year, lang),
    paper: paperName(
      {
        subjectNameBn: p.subjectNameBn,
        paper: { slug: p.paper, nameBn: p.paperNameBn, isSingle: p.isSingle },
      },
      s,
    ),
  });

/** Storage can be missing or throw (private mode, quota, disabled): reading then shows nothing. */
export function readRecent(): RecentPaper[] {
  try {
    return parseRecent(window.localStorage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
}

export function recordRecent(visit: RecentPaper): void {
  try {
    const next = addRecent(readRecent(), recentPaperSchema.parse(visit));
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Not remembered on this device; the page works the same.
  }
}
