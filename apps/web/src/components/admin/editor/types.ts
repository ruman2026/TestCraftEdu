import type { QuestionContent } from '@hsc/content-format';
import type { VersionDiffDTO } from '@/dto/admin/editor';

// Shapes the editor screens exchange with their callbacks (the server actions in `app/admin/questions/actions.ts`,
// or a stub in the preview gallery). Structural on purpose: the views never import a server module at runtime.

export interface FieldIssueDTO {
  path: string;
  code: string;
  message: string;
}
export type PreviewResponse =
  | { ok: true; html: Record<string, string>; issues: FieldIssueDTO[] }
  | { ok: false; error: string };
export type EditorResult =
  | {
      ok: true;
      versionNo?: number;
      publicCode?: string;
      notices?: number;
      reportsClosed?: number;
      status?: string;
    }
  | { ok: false; error: string; issues?: FieldIssueDTO[]; impact?: number };
export type LinkResult = { ok: true } | { ok: false; error: string; issues?: FieldIssueDTO[] };
export type CompareResponse = { ok: true; diff: VersionDiffDTO } | { ok: false; error: string };

export type ChangeKind = 'TYPO' | 'EXPLANATION' | 'FORMATTING' | 'OTHER';
export interface SaveInput {
  publicCode: string;
  content: QuestionContent;
  changeKind: 'TYPO' | 'ANSWER_KEY_CORRECTION' | 'EXPLANATION' | 'FORMATTING' | 'OTHER';
  changeNote: string;
  expectedVersionNo: number;
  confirmAnswerKeyChange?: boolean;
  closeReports?: boolean;
}

export type VariantType =
  'EXACT_REPEAT' | 'REWORDED' | 'OPTIONS_CHANGED' | 'NUMBERS_CHANGED' | 'CONCEPT_SAME';
