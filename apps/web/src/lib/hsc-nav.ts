import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { Crumb } from './board-nav';
import { subjectPaper } from './question-heading';

// Pure navigation helpers for the HSC chapter flow (PRD C.2, K.5, K.7; PUB-08…PUB-12): paths, names, breadcrumbs.
// Shared by the pages (server: titles, metadata, JSON-LD) and the client screens. Academic names are Bengali only.

type StudentDict = Dict['student'];
const seg = encodeURIComponent;

/** Lowercase ASCII slugs from the academic tables (PRD K.7); a one-paper subject's paper is `single`. */
export const hscHref = {
  subjects: '/hsc',
  papers: (subject: string) => `/hsc/${seg(subject)}`,
  chapters: (subject: string, paper: string) => `/hsc/${seg(subject)}/${seg(paper)}`,
  chapter: (subject: string, paper: string, chapter: string) =>
    `/hsc/${seg(subject)}/${seg(paper)}/${seg(chapter)}`,
  topic: (subject: string, paper: string, chapter: string, topic: string) =>
    `/hsc/${seg(subject)}/${seg(paper)}/${seg(chapter)}/${seg(topic)}`,
} as const;

export interface HscNode {
  slug: string;
  nameBn: string;
}

/** "পদার্থবিজ্ঞান ১ম পত্র"; a one-paper subject (ICT) is just the subject, never "একক পত্র". */
export function hscPaperName(subject: HscNode, paper: HscNode, s: StudentDict): string {
  return subjectPaper(
    { subjectNameBn: subject.nameBn, paperSlug: paper.slug, paperNameBn: paper.nameBn },
    s.question,
  );
}

/** "অধ্যায় ৩: গতিবিদ্যা" (PUB-10 row and the chapter page heading). */
export function hscChapterName(
  chapter: { chapterNo: number; nameBn: string },
  s: StudentDict,
  lang: Lang,
): string {
  return fmt(s.hsc.chapterName, { n: formatCount(chapter.chapterNo, lang), name: chapter.nameBn });
}

/**
 * Locked Topic ("টাইপ") display rule (founder, P2-S3): names are stored without numbers, so a leading number an
 * editor typed anyway ("টাইপ ৩: …", "Type 3 - …", "৩. …", "3) …") is dropped for display. Chips, badges, headings
 * and breadcrumbs show this clean name.
 */
export function cleanTopicName(name: string): string {
  const out = name
    .replace(/^\s*(?:টাইপ|type)\s*[0-9০-৯]+\s*[:.)\-–—·।]?\s*/iu, '')
    .replace(/^\s*[0-9০-৯]+\s*[:.)\-–—·।]\s+/u, '') // "৩. …", never "৩-মাত্রিক"
    .trim();
  return out === '' ? name.trim() : out;
}

/** "টাইপ ৩ · <name>": ordered topic lists only, numbered by position in the chapter's sort order (1-based). */
export function numberedTopicName(
  position: number,
  name: string,
  s: StudentDict,
  lang: Lang,
): string {
  return fmt(s.hsc.topicNumbered, { n: formatCount(position, lang), name: cleanTopicName(name) });
}

export interface HscCrumbContext {
  subject?: HscNode;
  paper?: HscNode;
  chapter?: HscNode;
  topic?: HscNode;
}

/** K.5 breadcrumbs: হোম › অধ্যায়ভিত্তিক প্রশ্ন › বিষয় › পত্র › অধ্যায় › টাইপ; the last crumb is the page itself. */
export function hscCrumbs(ctx: HscCrumbContext, s: StudentDict): Crumb[] {
  const out: Crumb[] = [
    { label: s.nav.home, href: '/' },
    { label: s.hsc.title, href: hscHref.subjects },
  ];
  const { subject, paper, chapter, topic } = ctx;
  if (subject) out.push({ label: subject.nameBn, href: hscHref.papers(subject.slug) });
  if (subject && paper)
    out.push({
      label: hscPaperName(subject, paper, s),
      href: hscHref.chapters(subject.slug, paper.slug),
    });
  if (subject && paper && chapter)
    out.push({
      label: chapter.nameBn,
      href: hscHref.chapter(subject.slug, paper.slug, chapter.slug),
    });
  if (subject && paper && chapter && topic)
    out.push({
      label: cleanTopicName(topic.nameBn),
      href: hscHref.topic(subject.slug, paper.slug, chapter.slug, topic.slug),
    });
  const last = out[out.length - 1];
  if (last) last.href = null;
  return out;
}

/** Number of stems a chapter or topic page carries in its HTML (PRD K.7: "first 10 question stems"). */
export const HSC_FIRST_PAGE = 10;
