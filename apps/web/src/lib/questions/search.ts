import { toSearchText } from '@hsc/content-format';
import type { Prisma } from '@hsc/db';
import type { Tx } from '@/lib/academic/nodes';

/**
 * Rebuild the whole QuestionSearch row for one question from its source tables (PRD D.3.7). Call it
 * inside the SAME transaction as every write that can change the row; never update columns piecemeal.
 * Running it twice changes nothing. Selects only non-answer columns: search must never touch the answer key.
 *
 * Arrays (PRD D.3.7, D.4):
 *  - chapterIds / topicIds come strictly from mappings, so an unmapped question never shows in chapter lists.
 *  - subjectIds are mapped subjects UNION the subjects of its ACTIVE appearance sources, so an unmapped
 *    board question is still found under a subject filter (the indexed filter that makes 2-character
 *    searches usable, PRD L.8) without appearing in chapter lists (founder decision, P1-S5).
 *  - examBodyIds, years, latestYear and syllabusVariantIds come from ACTIVE appearance sources only: an
 *    archived paper stops matching year/body filters. Academic node status is NOT applied here (students'
 *    queries join the node tables), so archiving a chapter never needs a mass refresh.
 *  - All arrays are sorted and de-duplicated: a second run produces a byte-identical row.
 */
function uniq<T extends string | number>(xs: T[]): T[] {
  return [...new Set(xs)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export type QuestionSearchRow = Omit<Prisma.QuestionSearchUncheckedCreateInput, 'questionId'> & {
  subjectIds: string[];
  chapterIds: string[];
  topicIds: string[];
  examBodyIds: string[];
  years: number[];
  syllabusVariantIds: string[];
};

/** The row refreshQuestionSearch would write, from the source tables; null = the question has no row. Read-only. */
export async function computeQuestionSearchRow(
  questionId: string,
  tx: Tx,
): Promise<QuestionSearchRow | null> {
  const q = await tx.question.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      type: true,
      status: true,
      isSample: true,
      examOnly: true,
      ownerTeacherId: true,
      currentVersionId: true,
    },
  });
  if (!q || !q.currentVersionId) return null;
  const v = await tx.questionVersion.findUniqueOrThrow({
    where: { id: q.currentVersionId },
    select: { searchText: true, stimulusGroup: { select: { bodySource: true } } },
  });
  // For passage questions the stimulus text is searchable too (PRD D.3.7).
  const searchText = v.stimulusGroup
    ? `${v.searchText} ${toSearchText(v.stimulusGroup.bodySource)}`.trim()
    : v.searchText;
  const [mappings, appearances] = await Promise.all([
    tx.questionAcademicMapping.findMany({
      where: { questionId },
      select: {
        chapterId: true,
        topicId: true,
        chapter: { select: { paper: { select: { subjectId: true } } } },
      },
    }),
    tx.questionAppearance.findMany({
      where: { questionId, examSource: { status: 'ACTIVE' } },
      select: {
        examSource: {
          select: { subjectId: true, examBodyId: true, examYear: true, syllabusVariantId: true },
        },
      },
    }),
  ]);
  const sources = appearances.map((a) => a.examSource);
  const years = uniq(sources.map((s) => s.examYear));
  const isPublic =
    q.status === 'PUBLISHED' && !q.isSample && !q.examOnly && q.ownerTeacherId === null;
  const row = {
    currentVersionId: q.currentVersionId,
    type: q.type,
    subjectIds: uniq([
      ...mappings.map((m) => m.chapter.paper.subjectId),
      ...sources.map((s) => s.subjectId),
    ]),
    chapterIds: uniq(mappings.map((m) => m.chapterId)),
    topicIds: uniq(mappings.flatMap((m) => (m.topicId ? [m.topicId] : []))),
    examBodyIds: uniq(sources.map((s) => s.examBodyId)),
    years,
    latestYear: years.length ? Math.max(...years) : null,
    syllabusVariantIds: uniq(
      sources.flatMap((s) => (s.syllabusVariantId ? [s.syllabusVariantId] : [])),
    ),
    searchText,
    isPublic,
  };
  return row;
}

export async function refreshQuestionSearch(questionId: string, tx: Tx): Promise<void> {
  const row = await computeQuestionSearchRow(questionId, tx);
  if (!row) {
    await tx.questionSearch.deleteMany({ where: { questionId } });
    return;
  }
  await tx.questionSearch.upsert({
    where: { questionId },
    create: { questionId, ...row },
    update: row,
  });
}
