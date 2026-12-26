/**
 * DTOs for the academic-structure screens (ADM-02, ADM-03, OV-01 to OV-03). The Gate 1 gallery mocks
 * and the real loaders (step 3) both produce exactly these shapes (UI_PAGE_INVENTORY C.1 step 2).
 * No Prisma model ever reaches a component.
 */
export type NodeStatus = 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
export type NodeKind = 'level' | 'curriculum' | 'subject' | 'paper' | 'chapter' | 'topic';
export type ExamBodyType = 'EDUCATION_BOARD' | 'UNIVERSITY' | 'INSTITUTION' | 'PLATFORM';

export interface NodeGroupLinkDTO {
  groupId: string;
  isCompulsory: boolean;
}

export interface AcademicNodeDTO {
  id: string;
  kind: NodeKind;
  nameBn: string;
  nameEn: string;
  /** Public URL segment; null for curriculum versions (they have none). Read-only after creation. */
  slug: string | null;
  /** Level, curriculum and subject code (import key). Read-only after creation. */
  code: string | null;
  /** paperNo (0 = single paper) or chapterNo. Read-only after creation. */
  number: number | null;
  status: NodeStatus;
  sortOrder: number;
  /** Distinct live (non-archived, non-private) questions mapped to this node and everything below it. */
  questionCount: number;
  /** Subjects only: the groups this subject belongs to. */
  groups?: NodeGroupLinkDTO[];
  /**
   * Chapters only (P2-S10a): the share of the chapter's public questions that guests and Free students see, 0 to 100.
   * null = the global default (ADM-25 `defaultFreeChapterPreviewPercent`).
   */
  freePreviewPercent?: number | null;
  /** Curriculum versions only; `effectiveToYear` null = current. */
  effectiveFromYear?: number;
  effectiveToYear?: number | null;
  children: AcademicNodeDTO[];
}

export interface GroupOptionDTO {
  id: string;
  code: string;
  nameBn: string;
  nameEn: string;
}

export interface ExamBodyDTO {
  id: string;
  type: ExamBodyType;
  code: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  status: NodeStatus;
  sortOrder: number;
  /** ACTIVE exam sources that use this body. */
  sourceCount: number;
  /** ALL_BOARDS: combined-paper imports and the board selector depend on it, so it cannot be archived. */
  archiveBlocked: boolean;
}

/** What archiving a node touches (OV-02, PRD J.2 "312 questions mapped"). */
export interface ArchiveImpactDTO {
  questionCount: number;
  /** Descendant nodes that would become hidden from students. */
  descendantCount: number;
  /** Exam sources, for exam bodies. */
  sourceCount: number;
}

export interface NodeFormValues {
  nameBn: string;
  nameEn: string;
  code: string;
  slug: string;
  number: string;
  status: NodeStatus;
  effectiveFromYear: string;
  effectiveToYear: string;
  /** Chapters only: 0 to 100, or '' for "use the global default". */
  freePreviewPercent: string;
  groups: NodeGroupLinkDTO[];
}

export interface ExamBodyFormValues {
  type: ExamBodyType;
  code: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  status: NodeStatus;
}

export type FieldKey =
  | 'nameBn'
  | 'nameEn'
  | 'code'
  | 'slug'
  | 'number'
  | 'effectiveFromYear'
  | 'effectiveToYear'
  | 'freePreviewPercent';

export type ActionError =
  | 'required'
  | 'invalid'
  | 'slug_taken'
  | 'code_taken'
  | 'number_taken'
  | 'single_paper_conflict'
  | 'current_curriculum_exists'
  | 'all_boards_protected'
  | 'generic';

/** Server actions return this; the drawers map `error` to Bengali copy next to `field`. */
export type ActionResult = { ok: true } | { ok: false; error: ActionError; field?: FieldKey };

/** Optional callbacks. Absent in the gallery (the views then simulate locally); wired in step 3. */
export interface AcademicActions {
  create?: (parentId: string | null, kind: NodeKind, v: NodeFormValues) => Promise<ActionResult>;
  update?: (id: string, kind: NodeKind, v: NodeFormValues) => Promise<ActionResult>;
  rename?: (id: string, kind: NodeKind, nameBn: string, nameEn: string) => Promise<ActionResult>;
  setStatus?: (id: string, kind: NodeKind, status: NodeStatus) => Promise<ActionResult>;
  /** New sibling order, ids only. */
  reorder?: (
    parentId: string | null,
    kind: NodeKind,
    orderedIds: string[],
  ) => Promise<ActionResult>;
  loadImpact?: (id: string, kind: NodeKind) => Promise<ArchiveImpactDTO>;
}

export interface ExamBodyActions {
  create?: (v: ExamBodyFormValues) => Promise<ActionResult>;
  update?: (id: string, v: ExamBodyFormValues) => Promise<ActionResult>;
  setStatus?: (id: string, status: NodeStatus) => Promise<ActionResult>;
  loadImpact?: (id: string) => Promise<ArchiveImpactDTO>;
}
