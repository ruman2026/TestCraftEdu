import type { FieldIssue } from '@hsc/content-format';
import { highestRole } from '@hsc/db';
import { z } from 'zod';
import type { Tx } from '@/lib/academic/nodes';
import { authorize, type Action } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import type { QuestionActor } from './service';

// Shared plumbing for the P1-S5 write paths (mappings, families, exam sources, appearances; PRD D.4).
// Same contract as service.ts: authorize first, ONE transaction, audit row and search refresh inside it.

export type LinkError =
  | 'invalid'
  | 'not_found'
  | 'chapter_archived'
  | 'topic_mismatch'
  | 'mapping_exists'
  | 'mapping_not_found'
  | 'family_exists'
  | 'family_key_taken'
  | 'already_in_family'
  | 'not_in_family'
  | 'family_archived'
  | 'source_exists'
  | 'source_archived'
  | 'source_has_appearances'
  | 'board_set_not_allowed'
  | 'source_inconsistent'
  | 'appearance_exists'
  | 'appearance_not_found'
  | 'sort_key_taken'
  | 'version_mismatch'
  | 'section_mismatch'
  | 'question_archived'
  | 'too_many';

export type LResult<T> =
  ({ ok: true } & T) | { ok: false; error: LinkError; issues?: FieldIssue[] };

export const lfail = (
  error: LinkError,
  issues?: FieldIssue[],
): { ok: false; error: LinkError; issues?: FieldIssue[] } =>
  issues ? { ok: false, error, issues } : { ok: false, error };

export const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 } as const;

export function assertCan(actor: QuestionActor, action: Action): void {
  if (!authorize(actor.user, action).ok) throw new DomainError('FORBIDDEN');
}

export function auditBase(actor: QuestionActor) {
  return {
    actorId: actor.user.id,
    actorRole: highestRole(actor.user.roles),
    ipHash: actor.ipHash,
  };
}

export async function lockQuestion(tx: Tx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Question" WHERE id = ${id}::uuid FOR UPDATE`;
}

export async function lockExamSource(tx: Tx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "ExamSource" WHERE id = ${id}::uuid FOR UPDATE`;
}

/** Parse untrusted input with a strict Zod schema; failures become field issues, never exceptions. */
export function parseInput<S extends z.ZodType>(
  schema: S,
  input: unknown,
): { ok: true; data: z.infer<S> } | { ok: false; issues: FieldIssue[] } {
  const r = schema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({
      path: i.path.join('.'),
      code: i.code.toUpperCase(),
      message: i.message,
    })),
  };
}

export const uuid = z.uuid();

/** Database refusals that mean a business rule; anything unknown is rethrown by the caller. */
export function mapLinkDbError(e: unknown): ReturnType<typeof lfail> | null {
  const msg = e instanceof Error ? e.message : '';
  if (/mapping_unique/.test(msg)) return lfail('mapping_exists');
  if (/QuestionAppearance_examSourceId_questionId_key/.test(msg)) return lfail('appearance_exists');
  if (/QuestionAppearance_examSourceId_sortKey_key/.test(msg)) return lfail('sort_key_taken');
  if (/FamilyMember_questionId_key/.test(msg)) return lfail('already_in_family');
  if (/QuestionFamily_familyKey_key/.test(msg)) return lfail('family_key_taken');
  if (/examsource_natural_key/.test(msg)) return lfail('source_exists');
  if (/board_paper_no_set/.test(msg)) return lfail('board_set_not_allowed');
  if (/EXAMSOURCE_INCONSISTENT/.test(msg)) return lfail('source_inconsistent');
  if (/EXAMSOURCE_ARCHIVED/.test(msg)) return lfail('source_archived');
  if (/APPEARANCE_INCONSISTENT/.test(msg))
    return lfail(
      /is not a version of this question/.test(msg) ? 'version_mismatch' : 'section_mismatch',
    );
  return null;
}
