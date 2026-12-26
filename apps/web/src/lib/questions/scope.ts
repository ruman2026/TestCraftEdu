import type { Tx } from '@/lib/academic/nodes';
import { authorize, type Action, type AuthUser } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import type { QuestionActor } from './service';

// Content Editor subject scoping (PRD C.0, Q12). An editor with no EditorSubjectAssignment rows may touch
// every subject; Content Admin and Super Admin are never scoped. `authorize()` holds the rule for ONE subject;
// these helpers resolve a question's subjects from its mappings and apply it. Call them inside the
// transaction, after locking the Question row, and before any write.
//
// Founder decision (P1-S5): a question with no mappings has no subject, so any editor with the action may
// open it (this is how the "Needs chapter" queue gets worked), but mapping it is limited to chapters in the
// editor's own subjects (see assertSubjectScope in the mapping service).

type ScopedAction = Extract<Action, 'question.edit' | 'question.publish' | 'report.handle'>;

/** Subjects of the question's current mappings (chapter -> paper -> subject), de-duplicated. */
export async function mappedSubjectIds(tx: Tx, questionId: string): Promise<string[]> {
  const rows = await tx.questionAcademicMapping.findMany({
    where: { questionId },
    select: { chapter: { select: { paper: { select: { subjectId: true } } } } },
  });
  return [...new Set(rows.map((r) => r.chapter.paper.subjectId))];
}

/** One subject must be in scope. Used for mapping targets and exam-source subjects. */
export function assertSubjectScope(
  actor: QuestionActor,
  subjectId: string,
  action: ScopedAction = 'question.edit',
): void {
  if (!authorize(actor.user, action, { subjectId }).ok) throw new DomainError('FORBIDDEN');
}

/**
 * The question must be in scope: unmapped, or at least one mapped subject is in the editor's assignment.
 * Throws DomainError('FORBIDDEN') otherwise (the surrounding transaction rolls back).
 */
export async function assertQuestionScope(
  tx: Tx,
  actor: QuestionActor,
  questionId: string,
  action: ScopedAction = 'question.edit',
): Promise<void> {
  const subjects = await mappedSubjectIds(tx, questionId);
  const ok =
    subjects.length === 0
      ? authorize(actor.user, action).ok
      : subjects.some((subjectId) => authorize(actor.user, action, { subjectId }).ok);
  if (!ok) throw new DomainError('FORBIDDEN');
}

export async function subjectIdOfChapter(tx: Tx, chapterId: string): Promise<string | null> {
  const c = await tx.chapter.findUnique({
    where: { id: chapterId },
    select: { paper: { select: { subjectId: true } } },
  });
  return c?.paper.subjectId ?? null;
}

/**
 * The subjects a list may show for this viewer, or `null` for "all". Mirrors `authorize`: Content Admin, Admin and
 * Super Admin are never scoped; a Content Editor with assignments sees their subjects plus unmapped questions.
 */
export function listScopeSubjectIds(user: AuthUser): string[] | null {
  if (user.roles.some((r) => r === 'CONTENT_ADMIN' || r === 'ADMIN' || r === 'SUPER_ADMIN'))
    return null;
  return user.editorSubjectIds.length > 0 ? [...user.editorSubjectIds] : null;
}
