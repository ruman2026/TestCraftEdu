import type { ImportMessage } from '@hsc/content-format';

export type RowAction =
  'CREATE' | 'NEW_VERSION' | 'SKIP_IDENTICAL' | 'METADATA_ONLY' | 'ERROR' | 'HELD_DUPLICATE';

export type Decision = 'SAME_ADD_APPEARANCE' | 'VARIANT' | 'DIFFERENT';

/** Small, safe-to-select summary stored in `ImportBatch.counts` (never the payload). */
export interface BatchCounts {
  total: number;
  byAction: Partial<Record<RowAction, number>>;
  /** Rows whose action is ERROR. */
  errors: number;
  warnings: number;
  /** Rows processed so far by the running job (progress bar). */
  processed: number;
  /** Rows still HELD_DUPLICATE without a decision. */
  heldUndecided: number;
}

export const emptyCounts = (): BatchCounts => ({
  total: 0,
  byAction: {},
  errors: 0,
  warnings: 0,
  processed: 0,
  heldUndecided: 0,
});

export interface ResolvedMapping {
  chapterId: string;
  topicId: string | null;
  isPrimary: boolean;
  exists: boolean;
}

export interface ResolvedAppearance {
  /** Natural key of the ExamSource (E.4): resolved ids. */
  source: {
    examBodyId: string;
    examKind: string;
    examYear: number;
    subjectId: string;
    paperId: string | null;
    section: 'MCQ' | 'CQ' | 'COMBINED';
    setCode: string | null;
    unitCode: string | null;
    syllabusVariantId: string | null;
    citation: string | null;
  };
  /** Existing source id; null = the commit creates it. */
  examSourceId: string | null;
  questionNumberLabel: string;
  sortKey: number;
  marks: number | null;
  citation: string | null;
  /** The same question already appears in this source: skipped as identical (E.4). */
  alreadyThere: boolean;
}

export interface ResolvedFamily {
  familyKey: string;
  variantType: string;
  titleBn: string | null;
  familyId: string | null;
  alreadyMember: boolean;
}

export interface RecordPlan {
  action: RowAction;
  messages: ImportMessage[];
  /** Existing question (key match, or the duplicate this row is held against). */
  questionId: string | null;
  questionCode: string | null;
  /** Latest version of the existing question. */
  latestVersionId: string | null;
  latestVersionNo: number | null;
  questionStatus: string | null;
  mappings: ResolvedMapping[];
  appearances: ResolvedAppearance[];
  family: ResolvedFamily | null;
  /**
   * The closest existing question when the stem is near-identical (E.7, similarity >= 0.85, same subject). The warning
   * message names it in words; this carries it structurally so the commit can file the pair for ADM-12 (PRD J.7).
   */
  nearDuplicate?: { questionId: string; similarity: number };
}

export const hasError = (m: readonly ImportMessage[]): boolean =>
  m.some((x) => x.level === 'ERROR');
