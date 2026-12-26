import { isStaff, type Prisma, type PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import type { AuthUser } from '../auth/authorize';
import { getEffectivePlan } from '../plans/effective';
import { readNumberSetting } from '../settings/read';

// Chapter preview gating (P2-S10a). Guests and Free students open a share of each chapter; Premium students and staff
// open all of it. The share is `Chapter.freePreviewPercent`, or the `defaultFreeChapterPreviewPercent` setting when the
// chapter has none. 100 means the whole chapter is free.
//
// The free set is ONE set per chapter: the first `keep` public questions in id order (UUIDv7 = creation order, the same
// order the lists page in), extended to the end of the StimulusGroup block it cuts into (PRD D.3.8: blocks stay whole).
// Topic pages and chapter / topic practice sessions intersect with that set, so a chapter cannot be unlocked topic by
// topic. Only what a student can open is limited: stems stay on the public pages for search engines (PRD K.7), and the
// answers stay behind the reveal / check APIs.

type Db = PrismaClient | Prisma.TransactionClient;

/** A gated chapter always shows at least this many questions. */
export const PREVIEW_MIN_ITEMS = 3;

/** How many of `total` questions the free preview opens. `percent` >= 100 opens all of them. */
export function previewKeep(total: number, percent: number): number {
  if (total <= 0) return 0;
  if (percent >= 100) return total;
  return Math.min(total, Math.max(PREVIEW_MIN_ITEMS, Math.ceil((total * percent) / 100)));
}

/** The chapter's own percent when it has one, else the platform default. */
export function effectivePercent(chapterPercent: number | null | undefined, dflt: number): number {
  return chapterPercent ?? dflt;
}

export const readDefaultPreviewPercent = (db: Db): Promise<number> =>
  readNumberSetting(db, 'defaultFreeChapterPreviewPercent');

export interface PreviewCutoff {
  /** True when some of the chapter's questions are beyond the free preview. */
  gated: boolean;
  /** Public questions in the whole chapter. */
  total: number;
  /** The last question id of the free set; null when nothing is gated. */
  cutoffId: string | null;
  percent: number;
}

const OPEN: Omit<PreviewCutoff, 'percent' | 'total'> = { gated: false, cutoffId: null };

/** The free set of one chapter (see the module note). Two small queries; none when the chapter is fully free. */
export async function chapterPreviewCutoff(
  db: Db,
  chapter: { id: string; freePreviewPercent: number | null },
  defaultPercent: number,
): Promise<PreviewCutoff> {
  const percent = effectivePercent(chapter.freePreviewPercent, defaultPercent);
  if (percent >= 100) return { ...OPEN, total: 0, percent };
  const base: Prisma.QuestionWhereInput = {
    ...PUBLIC_QUESTION_WHERE,
    mappings: { some: { chapterId: chapter.id } },
  };
  const total = await db.question.count({ where: base });
  const keep = previewKeep(total, percent);
  if (keep >= total) return { ...OPEN, total, percent };
  const edge = await db.question.findMany({
    where: base,
    orderBy: { id: 'asc' },
    skip: keep - 1,
    take: 1,
    select: { id: true, stimulusGroupId: true },
  });
  const last = edge[0];
  if (!last) return { ...OPEN, total, percent };
  let cutoffId = last.id;
  if (last.stimulusGroupId) {
    // The cut falls inside a passage block: the rest of the block is free too, so the block is never split.
    const tail = await db.question.findFirst({
      where: { ...base, stimulusGroupId: last.stimulusGroupId },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    if (tail && tail.id > cutoffId) cutoffId = tail.id;
  }
  // The block may have run to the end of the chapter: then nothing is left to lock.
  const beyond = await db.question.count({ where: { ...base, id: { gt: cutoffId } }, take: 1 });
  return beyond === 0 ? { ...OPEN, total, percent } : { gated: true, total, cutoffId, percent };
}

/** Premium students and staff see everything. A guest or a Free student sees the free preview. Reads the database. */
export async function bypassesGating(db: Db, user: AuthUser | null): Promise<boolean> {
  if (!user || user.status !== 'ACTIVE') return false;
  if (isStaff(user.roles)) return true;
  const plan = await getEffectivePlan(db, user.id);
  return !plan.isFree;
}

/**
 * Are this question's CQ answers Premium-only for a guest or Free student? True when the question is mapped and every
 * chapter it is mapped to has a free preview below 100%: one fully free chapter that carries it opens the answers.
 * A question with no chapter mapping follows the platform default (it has no chapter of its own to override it).
 */
export async function cqAnswersGated(db: Db, questionId: string): Promise<boolean> {
  const dflt = await readDefaultPreviewPercent(db);
  const rows = await db.questionAcademicMapping.findMany({
    where: { questionId },
    select: { chapter: { select: { freePreviewPercent: true } } },
    take: 50,
  });
  const percents = rows.length
    ? rows.map((r) => effectivePercent(r.chapter.freePreviewPercent, dflt))
    : [dflt];
  return percents.every((p) => p < 100);
}
