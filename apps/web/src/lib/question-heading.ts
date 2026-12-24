import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import { SINGLE_PAPER_SLUG, type QuestionPageDTO } from '@/dto/public/questions';

// Human-readable names for a public question (PUB-07 heading, top bar, <title>, OG, JSON-LD). Never the raw
// publicCode: that stays in the URL and in the small "Code:" reference under the question. Pure, so the server
// (metadata) and the client screen (both languages) share it. Academic names exist in Bengali only.

type QuestionCopy = Dict['student']['question'];

export type PaperRef = { subjectNameBn: string; paperSlug: string; paperNameBn: string | null };

/** "পদার্থবিজ্ঞান ১ম পত্র"; a one-paper subject (slug `single`, e.g. ICT's "একক পত্র") is just the subject. */
export function subjectPaper(r: PaperRef, q: QuestionCopy): string {
  const subject = r.subjectNameBn;
  const p = r.paperSlug === SINGLE_PAPER_SLUG ? '' : (r.paperNameBn?.trim() ?? '');
  return p && p !== subject ? fmt(q.subjectPaper, { subject, paper: p }) : subject;
}

/** "বহুনির্বাচনি প্রশ্ন" / "সৃজনশীল প্রশ্ন": the fallback when nothing better is known. */
export function questionTypeLabel(page: QuestionPageDTO, q: QuestionCopy): string {
  return page.question.type === 'CQ' ? q.titleCq : q.titleMcq;
}

/**
 * The page heading, from the primary chapter mapping ("পদার্থবিজ্ঞান ১ম পত্র · গতিবিদ্যা"), else the latest board
 * appearance ("ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র"), else the question type.
 */
export function questionHeading(page: QuestionPageDTO, q: QuestionCopy, lang: Lang): string {
  const ch = page.chapter;
  if (ch)
    return fmt(q.titleChapter, {
      paper: subjectPaper(ch, q),
      chapter: ch.chapterNameBn,
    });
  const a = page.appearances[0];
  if (a)
    return fmt(q.titleBoard, {
      board: a.isAllBoards ? a.bodyNameBn : fmt(q.boardName, { body: a.bodyNameBn }),
      year: formatCount(a.year, lang),
      paper: subjectPaper(a, q),
    });
  return questionTypeLabel(page, q);
}

/** The one-line top bar: the chapter, else subject and paper, else the question type. */
export function questionShortTitle(page: QuestionPageDTO, q: QuestionCopy): string {
  if (page.chapter) return page.chapter.chapterNameBn;
  const a = page.appearances[0];
  if (a) return subjectPaper(a, q);
  return questionTypeLabel(page, q);
}
