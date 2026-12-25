import type { PrismaClient } from '@hsc/db';
import { computeQuestionSearchRow, refreshQuestionSearch, type QuestionSearchRow } from './search';

// Nightly QuestionSearch reconciliation (PRD D.3.7, N.4.1 #10). A safety net, not the mechanism: every write already
// calls refreshQuestionSearch in its own transaction. Pages through Question ids 1,000 at a time, recomputes each
// row read-only, compares it with what is stored (including rows that should not exist), and repairs a drifted
// question by calling refreshQuestionSearch in a short transaction of its own (so it writes fresh data, never the
// precomputed copy). Running it again right after changes nothing.

export const RECONCILE_PAGE = 1000;

const ARRAY_KEYS = [
  'subjectIds',
  'chapterIds',
  'topicIds',
  'examBodyIds',
  'years',
  'syllabusVariantIds',
] as const;

type Stored = {
  questionId: string;
  currentVersionId: string;
  type: string;
  subjectIds: string[];
  chapterIds: string[];
  topicIds: string[];
  examBodyIds: string[];
  years: number[];
  latestYear: number | null;
  syllabusVariantIds: string[];
  searchText: string;
  isPublic: boolean;
};

function sameRow(expected: QuestionSearchRow, stored: Stored): boolean {
  if (
    expected.currentVersionId !== stored.currentVersionId ||
    expected.type !== stored.type ||
    (expected.latestYear ?? null) !== stored.latestYear ||
    expected.searchText !== stored.searchText ||
    expected.isPublic !== stored.isPublic
  )
    return false;
  return ARRAY_KEYS.every((k) => {
    const a = expected[k] as ReadonlyArray<string | number>;
    const b = stored[k] as ReadonlyArray<string | number>;
    return a.length === b.length && a.every((x, i) => x === b[i]);
  });
}

export interface ReconcileResult {
  checked: number;
  /** Rows that were missing, wrong, or should not exist, and were repaired. */
  drift: number;
}

export async function reconcileQuestionSearch(
  prisma: PrismaClient,
  opts: { pageSize?: number } = {},
): Promise<ReconcileResult> {
  const pageSize = opts.pageSize ?? RECONCILE_PAGE;
  let checked = 0;
  let drift = 0;
  let after: string | null = null;
  for (;;) {
    const ids: { id: string }[] = await prisma.question.findMany({
      where: after ? { id: { gt: after } } : {},
      select: { id: true },
      orderBy: { id: 'asc' },
      take: pageSize,
    });
    if (ids.length === 0) break;
    const stored = await prisma.questionSearch.findMany({
      where: { questionId: { in: ids.map((r) => r.id) } },
    });
    const byId = new Map(stored.map((r) => [r.questionId, r as Stored]));
    for (const { id } of ids) {
      checked++;
      const expected = await computeQuestionSearchRow(id, prisma);
      const row = byId.get(id);
      const ok = expected ? row !== undefined && sameRow(expected, row) : row === undefined;
      if (ok) continue;
      await prisma.$transaction((tx) => refreshQuestionSearch(id, tx));
      drift++;
    }
    after = ids[ids.length - 1]?.id ?? null;
    if (ids.length < pageSize) break;
  }
  return { checked, drift };
}
