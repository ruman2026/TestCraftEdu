import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import { SINGLE_PAPER_SLUG, type BoardBodyDTO, type BoardSection } from '@/dto/public/questions';
import { subjectPaper } from './question-heading';

// Board Questions flow (PRD C.3, K.5, K.7; PUB-02…PUB-06): canonical paths, names, breadcrumbs and count lines.
// Pure, so the server (metadata, JSON-LD) and the client screens (both UI languages) share one source of truth.
// Academic and board names exist in Bengali only; digits follow the UI language.

type StudentDict = Dict['student'];

export type SectionSlug = 'mcq' | 'cq' | 'combined';
export const sectionSlug = (s: BoardSection): SectionSlug => s.toLowerCase() as SectionSlug;

const seg = encodeURIComponent;

/** Lowercase ASCII slugs from the academic tables (PRD K.7); the section is the last segment. */
export const boardHref = {
  chooser: '/board',
  years: (body: string) => `/board/${seg(body)}`,
  subjects: (body: string, year: number) => `/board/${seg(body)}/${year}`,
  papers: (body: string, year: number, subject: string) =>
    `/board/${seg(body)}/${year}/${seg(subject)}`,
  paper: (body: string, year: number, subject: string, paper: string, section: BoardSection) =>
    `/board/${seg(body)}/${year}/${seg(subject)}/${seg(paper)}/${sectionSlug(section)}`,
};

/** "ঢাকা বোর্ড"; the all-board paper body is already called "সকল বোর্ড". */
export const boardName = (body: Pick<BoardBodyDTO, 'nameBn' | 'isAllBoards'>, s: StudentDict) =>
  body.isAllBoards ? body.nameBn : fmt(s.question.boardName, { body: body.nameBn });

/** "ঢাকা বোর্ড ২০২৫". */
export const boardYearName = (
  body: Pick<BoardBodyDTO, 'nameBn' | 'isAllBoards'>,
  year: number,
  s: StudentDict,
  lang: Lang,
) => fmt(s.board.boardYear, { board: boardName(body, s), year: formatCount(year, lang) });

export interface PaperNameInput {
  subjectNameBn: string;
  paper: { slug: string; nameBn: string; isSingle: boolean };
}

/** "পদার্থবিজ্ঞান ১ম পত্র"; a one-paper subject is just its name (never "একক পত্র"). */
export const paperName = ({ subjectNameBn, paper }: PaperNameInput, s: StudentDict) =>
  subjectPaper(
    {
      subjectNameBn,
      paperSlug: paper.isSingle ? SINGLE_PAPER_SLUG : paper.slug,
      paperNameBn: paper.nameBn,
    },
    s.question,
  );

/** The paper page heading (founder-approved format): "ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র". */
export const paperHeading = (
  ctx: { body: BoardBodyDTO; year: number } & PaperNameInput,
  s: StudentDict,
  lang: Lang,
) =>
  fmt(s.question.titleBoard, {
    board: boardName(ctx.body, s),
    year: formatCount(ctx.year, lang),
    paper: paperName(ctx, s),
  });

/** "২৫টির মধ্যে ২৩টি প্রশ্ন আছে" when the paper is known to be incomplete (PRD C.3), else "২৩টি প্রশ্ন". */
export function paperCountLine(
  available: number,
  expected: number | null,
  s: StudentDict,
  lang: Lang,
): string {
  const n = formatCount(available, lang);
  return expected !== null && expected > available
    ? fmt(s.board.partial, { total: formatCount(expected, lang), n })
    : fmt(s.board.questionCount, { n });
}

/** A printed question number as printed; a plain number gets the UI language's digits ("১২" / "12"). */
export const printedNumber = (label: string, lang: Lang) =>
  /^\d+$/.test(label) ? formatCount(Number(label), lang) : label;

export interface Crumb {
  label: string;
  /** `null` = the current page (last crumb, not a link). */
  href: string | null;
}

export interface CrumbContext {
  body?: Pick<BoardBodyDTO, 'slug' | 'nameBn'>;
  year?: number;
  subject?: { slug: string; nameBn: string };
  /** The paper page: the last crumb is "subject paper" (DESIGN_SYSTEM §3.2). */
  paper?: PaperNameInput['paper'];
}

/** K.5 breadcrumbs: হোম › বোর্ড প্রশ্ন › ঢাকা › ২০২৫ › পদার্থবিজ্ঞান ১ম পত্র; the last crumb is the page itself. */
export function boardCrumbs(ctx: CrumbContext, s: StudentDict, lang: Lang): Crumb[] {
  const out: Crumb[] = [
    { label: s.nav.home, href: '/' },
    { label: s.nav.board, href: boardHref.chooser },
  ];
  const { body, year, subject, paper } = ctx;
  if (body) out.push({ label: body.nameBn, href: boardHref.years(body.slug) });
  if (body && year !== undefined)
    out.push({ label: formatCount(year, lang), href: boardHref.subjects(body.slug, year) });
  if (body && year !== undefined && subject)
    out.push(
      paper
        ? { label: paperName({ subjectNameBn: subject.nameBn, paper }, s), href: null }
        : { label: subject.nameBn, href: boardHref.papers(body.slug, year, subject.slug) },
    );
  const last = out[out.length - 1];
  if (last) last.href = null;
  return out;
}

/** The section a paper row links to (PUB-05): MCQ, else CQ, else COMBINED; `null` = nothing published yet. */
export function defaultSection(sections: Array<{ section: BoardSection }>): BoardSection | null {
  for (const want of ['MCQ', 'CQ', 'COMBINED'] as const)
    if (sections.some((s) => s.section === want)) return want;
  return null;
}

/** A run of consecutive paper questions that share one passage (§4.4.2), or a single question (`stimulus` null). */
export interface PaperBlock<T> {
  key: string;
  stimulus: { id: string; titleBn: string | null; bodyHtml: string } | null;
  members: T[];
}

type BlockItem = {
  sortKey: number;
  questionNumberLabel: string;
  question: {
    publicCode: string;
    stimulus: { id: string; titleBn: string | null; bodyHtml: string } | null;
  };
};

/**
 * Printed order in, blocks out: consecutive questions with the same passage form one block, so the passage is drawn
 * once above its questions and never between them (PRD D.3.8, DESIGN_SYSTEM §4.4.2).
 */
export function paperBlocks<T extends BlockItem>(items: T[]): PaperBlock<T>[] {
  const out: PaperBlock<T>[] = [];
  for (const it of items) {
    const s = it.question.stimulus;
    const last = out[out.length - 1];
    if (s && last?.stimulus?.id === s.id) last.members.push(it);
    else out.push({ key: `${it.sortKey}-${it.question.publicCode}`, stimulus: s, members: [it] });
  }
  return out;
}

/**
 * "প্রশ্ন ১২–১৪" from the printed numbers. `null` (no range claimed) when a label is not a plain number, or when only
 * one question of the passage is published ("৪৬–৪৬" would read as a mistake).
 */
export function blockRange(members: Array<{ questionNumberLabel: string }>) {
  const labels = members.map((m) => m.questionNumberLabel);
  if (labels.length < 2 || !labels.every((l) => /^\d+$/.test(l))) return null;
  const ns = labels.map(Number);
  return { from: Math.min(...ns), to: Math.max(...ns) };
}
