import { toSearchText } from '@hsc/content-format';
import type { Tx } from '@/lib/academic/nodes';

/**
 * Rebuild the whole QuestionSearch row for one question from its source tables (PRD D.3.7). Call it
 * inside the SAME transaction as every write that can change the row; never update columns piecemeal.
 * Running it twice changes nothing. Selects only non-answer columns: search must never touch the answer key.
 *
 * Mapping, appearance, exam-body and syllabus-variant arrays stay empty until P1-S5 adds those tables;
 * that slice extends this function.
 */
export async function refreshQuestionSearch(questionId: string, tx: Tx): Promise<void> {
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
  if (!q || !q.currentVersionId) {
    await tx.questionSearch.deleteMany({ where: { questionId } });
    return;
  }
  const v = await tx.questionVersion.findUniqueOrThrow({
    where: { id: q.currentVersionId },
    select: { searchText: true, stimulusGroup: { select: { bodySource: true } } },
  });
  // For passage questions the stimulus text is searchable too (PRD D.3.7).
  const searchText = v.stimulusGroup
    ? `${v.searchText} ${toSearchText(v.stimulusGroup.bodySource)}`.trim()
    : v.searchText;
  const isPublic =
    q.status === 'PUBLISHED' && !q.isSample && !q.examOnly && q.ownerTeacherId === null;
  const row = {
    currentVersionId: q.currentVersionId,
    type: q.type,
    subjectIds: [],
    chapterIds: [],
    topicIds: [],
    examBodyIds: [],
    years: [],
    latestYear: null,
    syllabusVariantIds: [],
    searchText,
    isPublic,
  };
  await tx.questionSearch.upsert({
    where: { questionId },
    create: { questionId, ...row },
    update: row,
  });
}
