/**
 * DTOs for the import screens (ADM-04, ADM-05, ADM-06, OV-04, OV-05). The Gate 1 gallery mocks and
 * the real loaders (after sign-off) both produce exactly these shapes. Explicit field lists only:
 * the uploaded file (`ImportPayload`) is never part of any DTO, so a list or report read can never
 * pull the 20 MB blob (founder note, P1-S6).
 */
export type ImportMode = 'CREATE_ONLY' | 'UPSERT';
export type ImportBatchStatus =
  | 'VALIDATING'
  | 'VALIDATED'
  | 'COMMITTING'
  | 'COMMITTED'
  | 'PARTIAL'
  | 'FAILED'
  | 'ROLLED_BACK'
  | 'DISCARDED';
export type ImportRowAction =
  'CREATE' | 'NEW_VERSION' | 'SKIP_IDENTICAL' | 'METADATA_ONLY' | 'ERROR' | 'HELD_DUPLICATE';
export type ImportDecision = 'SAME_ADD_APPEARANCE' | 'VARIANT' | 'DIFFERENT';

export type ImportCountsDTO = {
  total: number;
  byAction: Partial<Record<ImportRowAction, number>>;
};

export interface ImportBatchDTO {
  id: string;
  fileName: string;
  mode: ImportMode;
  status: ImportBatchStatus;
  counts: ImportCountsDTO;
  createdByName: string;
  /** ISO 8601. */
  createdAt: string;
  committedAt: string | null;
}

/** Background-job progress for VALIDATING / COMMITTING (counts only, never row data). */
export interface ImportProgressDTO {
  done: number;
  total: number;
}

export interface ImportMessageDTO {
  level: 'ERROR' | 'WARNING';
  /** Stable machine code (e.g. KATEX_PARSE), shown small for support. */
  code: string;
  /** One plain sentence for the admin. */
  message: string;
  /** Path inside the record, e.g. `options[2].text`. */
  field?: string;
}

export interface ImportRowDTO {
  id: string;
  /** 1-based position in the file, as the admin counts it. */
  position: number;
  importKey: string;
  action: ImportRowAction;
  decision: ImportDecision | null;
  /** Public code of the question this row created or touched; null for errors and held rows. */
  questionCode: string | null;
  messages: ImportMessageDTO[];
}

/** OV-04: one row with the question as the file states it. */
export interface ImportRowDetailDTO extends ImportRowDTO {
  stemText: string;
  optionTexts: string[];
  /** HELD_DUPLICATE only: the question already in the bank. */
  heldAgainst: { publicCode: string; stemText: string } | null;
}

/** File-level problems (schema version, size, hash mismatch), in plain words (E.11). */
export interface ImportFileErrorDTO {
  code: string;
  message: string;
}

/** OV-05: what a rollback would do (PRD J.6, E.8). */
export interface RollbackPreviewDTO {
  /** Questions created by this batch and not used anywhere else: deleted for good. */
  deleteCount: number;
  /** Created by this batch but used elsewhere: archived instead. */
  archiveCount: number;
  /** New versions this batch added that will be removed. */
  versionCount: number;
  /** Rows the batch did not change (skipped, links only): left exactly as they are. */
  untouchedCount: number;
}

export interface ImportDecisionValues {
  decision: ImportDecision;
  reason: string;
}

/** One poll of the wizard (ADM-04): everything the screen needs, nothing from the payload. */
export interface ImportWizardStateDTO {
  batch: ImportBatchDTO;
  /** Null while the total is not known yet (validation). */
  progress: ImportProgressDTO | null;
  fileErrors: ImportFileErrorDTO[];
  /** Errors and held duplicates only. */
  attentionRows: ImportRowDetailDTO[];
}

export interface ImportErrorCodeCountDTO {
  code: string;
  count: number;
}

export interface ImportReportDTO {
  batch: ImportBatchDTO;
  rows: ImportRowDTO[];
  /** Cursor for the next page of rows, null at the end. */
  nextCursor: string | null;
  /** Only the codes that occur on ERROR rows (drives the second filter row). */
  errorCodes: ImportErrorCodeCountDTO[];
}

export interface ImportRowFilter {
  action?: ImportRowAction;
  code?: string;
}
