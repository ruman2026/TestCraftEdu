/**
 * DTOs for the read-only question screens (ADM-07 list, ADM-08 preview, P1-S8). Admin-only: the detail DTO
 * carries answers and explanations because the admin preview shows everything (DESIGN_SYSTEM §4.4.1 "Admin
 * Preview"). It must never be reused for a student or public route. Built by explicit `select` in
 * `lib/questions/admin-read.ts`; no Prisma model reaches a component.
 */
export type QuestionKind = 'MCQ' | 'CQ';
export type QuestionStatusDTO = 'DRAFT' | 'PUBLISHED' | 'HIDDEN_PENDING_REVIEW' | 'ARCHIVED';
export type TriageDTO = 'GREEN' | 'YELLOW' | 'RED' | 'NOT_RUN';
export type McqFormatDTO = 'STANDARD' | 'MULTIPLE_COMPLETION';
export type CqLabelDTO = 'KA' | 'KHA' | 'GA' | 'GHA';

export interface QuestionListItemDTO {
  publicCode: string;
  type: QuestionKind;
  status: QuestionStatusDTO;
  isSample: boolean;
  examOnly: boolean;
  /** Plain text of the stem (formulas and images shortened), at most 200 characters. Never HTML. */
  stemExcerpt: string;
  language: 'BN' | 'EN';
  triage: TriageDTO;
  versionNo: number;
  mappingCount: number;
  /** Primary (else first) mapping as "subject · paper · chapter", Bengali name; null when unmapped. */
  chapterLabel: string | null;
}

export type RightsStatusDTO =
  | 'UNKNOWN'
  | 'ORIGINAL'
  | 'OFFICIAL_EXAM_PAPER'
  | 'LICENSED'
  | 'TEACHER_OWNED'
  | 'THIRD_PARTY_UNLICENSED';

export interface QuestionListFilters {
  subject?: string;
  paperId?: string;
  chapterId?: string;
  topicId?: string;
  needsChapter?: boolean;
  triage?: TriageDTO;
  type?: QuestionKind;
  status?: QuestionStatusDTO;
  /** true = only exam-only questions, false = none of them. */
  examOnly?: boolean;
  rights?: RightsStatusDTO;
  /**
   * A Content Editor's assigned subjects: the list then shows those subjects' questions plus unmapped ones (PRD C.0).
   * Never read from the URL; the page derives it from the signed-in user.
   */
  scopeSubjectIds?: string[];
}

export interface QuestionListDTO {
  items: QuestionListItemDTO[];
  nextCursor: string | null;
}

export interface FilterOptionsDTO {
  subjects: Array<{ code: string; nameBn: string }>;
  papers: Array<{ id: string; subjectCode: string; nameBn: string }>;
  chapters: Array<{ id: string; paperId: string; nameBn: string }>;
  /** Topics are loaded for the picker; they stay empty where a screen does not need them. */
  topics: Array<{ id: string; chapterId: string; nameBn: string }>;
}

export interface McqOptionDTO {
  position: number;
  html: string;
  isCorrect: boolean;
  /** "Why this option" note (HTML), when the editor wrote one. */
  noteHtml: string | null;
}

export interface CqSubQuestionDTO {
  label: CqLabelDTO;
  promptHtml: string;
  marks: number;
  cognitiveLevel: 'KNOWLEDGE' | 'COMPREHENSION' | 'APPLICATION' | 'HIGHER_ABILITY' | null;
  answerHtml: string | null;
}

export interface ExplanationDTO {
  conceptHtml: string | null;
  reasoningHtml: string | null;
  misconceptionHtml: string | null;
  origin: 'HUMAN' | 'AI_DRAFTED' | 'AI_DRAFTED_HUMAN_EDITED';
}

export interface StimulusDTO {
  titleBn: string | null;
  bodyHtml: string;
  /** Position of this question inside its passage, 1-based. */
  order: number;
  /** All members of the block, in order, so the preview can say "প্রশ্ন ২ / ৩". */
  members: Array<{ publicCode: string; order: number }>;
}

export interface VersionRowDTO {
  versionNo: number;
  changeKind: string;
  changeNote: string | null;
  createdAt: string;
  triage: TriageDTO;
  isCurrent: boolean;
}

export interface MappingRowDTO {
  subjectNameBn: string;
  paperNameBn: string;
  chapterNameBn: string;
  topicNameBn: string | null;
  isPrimary: boolean;
  source: 'IMPORT' | 'EDITOR' | 'AI_SUGGESTED_ACCEPTED';
}

export interface AppearanceRowDTO {
  bodyNameBn: string;
  examKind: string;
  year: number;
  section: 'MCQ' | 'CQ' | 'COMBINED';
  questionNumberLabel: string;
  printedVersionNo: number;
  isAllBoards: boolean;
  syllabusVariantNameBn: string | null;
  citation: string | null;
}

export interface FamilyDTO {
  familyKey: string;
  variantType: string;
  members: Array<{ publicCode: string; isThis: boolean }>;
}

export interface QuestionPreviewDTO {
  publicCode: string;
  type: QuestionKind;
  status: QuestionStatusDTO;
  language: 'BN' | 'EN';
  isSample: boolean;
  examOnly: boolean;
  verification: 'UNVERIFIED' | 'AI_TRIAGED' | 'HUMAN_CHECKED' | 'VERIFIED';
  /** The version shown: the current one, or the one asked for with `?v=N`. */
  versionNo: number;
  currentVersionNo: number;
  /** Versions an appearance records as printed whose stem or options differ from the current one (PRD C.3). */
  printedVersionNos: number[];
  triage: TriageDTO;
  triageCodes: string[];
  mcqFormat: McqFormatDTO | null;
  defaultMarks: number;
  stemHtml: string;
  options: McqOptionDTO[];
  explanation: ExplanationDTO | null;
  subQuestions: CqSubQuestionDTO[];
  stimulus: StimulusDTO | null;
  versions: VersionRowDTO[];
  mappings: MappingRowDTO[];
  appearances: AppearanceRowDTO[];
  family: FamilyDTO | null;
  rights: { status: string; sourceType: string | null; sourceNote: string | null };
}
