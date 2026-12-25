import { highestRole, writeAudit, type PrismaClient } from '@hsc/db';
import type { ResolveInput } from '@/dto/admin/reports';
import { authorize } from '../auth/authorize';
import { DomainError } from '../auth/errors';
import { lockQuestion, TX_OPTIONS } from '../questions/links-common';
import { assertQuestionScope } from '../questions/scope';
import { refreshQuestionSearch } from '../questions/search';
import type { QuestionActor } from '../questions/service';

// ADM-14 actions (PRD C.8, J.8). Every function authorizes first, runs in ONE transaction, locks the question row, applies
// the Content Editor subject scope, and writes its audit row in the same transaction. A report is never deleted: it is
// closed with an outcome, a note the reporter sees, and (for Fixed) the version that is current when staff closed it.
// Editor auto-close ("Close linked reports as Fixed" on save) is P2-S9; this is the manual path.

export type ReportActionError = 'forbidden' | 'not_found' | 'nothing_open' | 'not_published';
export type ReportActionResult<T = Record<never, never>> =
  ({ ok: true } & T) | { ok: false; error: ReportActionError };

const base = (actor: QuestionActor) => ({
  actorId: actor.user.id,
  actorRole: highestRole(actor.user.roles),
  ipHash: actor.ipHash,
});

const LIVE = ['OPEN', 'IN_REVIEW'] as const;

async function inTx<T>(
  prisma: PrismaClient,
  actor: QuestionActor,
  publicCode: string,
  body: (
    tx: Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
    q: { id: string; currentVersionId: string | null; status: string },
  ) => Promise<ReportActionResult<T>>,
): Promise<ReportActionResult<T>> {
  if (!authorize(actor.user, 'report.handle').ok) return { ok: false, error: 'forbidden' };
  try {
    return await prisma.$transaction(async (tx) => {
      const found = await tx.question.findUnique({ where: { publicCode }, select: { id: true } });
      if (!found) return { ok: false as const, error: 'not_found' as const };
      await lockQuestion(tx, found.id);
      await assertQuestionScope(tx, actor, found.id, 'report.handle');
      const q = await tx.question.findUniqueOrThrow({
        where: { id: found.id },
        select: { id: true, currentVersionId: true, status: true },
      });
      return body(tx, q);
    }, TX_OPTIONS);
  } catch (e) {
    if (e instanceof DomainError && e.code === 'FORBIDDEN')
      return { ok: false, error: 'forbidden' };
    throw e;
  }
}

/** OPEN -> IN_REVIEW for every open report on the question. */
export function markInReview(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: { publicCode: string },
): Promise<ReportActionResult<{ changed: number }>> {
  return inTx<{ changed: number }>(prisma, actor, input.publicCode, async (tx, q) => {
    const r = await tx.mistakeReport.updateMany({
      where: { questionId: q.id, status: 'OPEN' },
      data: { status: 'IN_REVIEW' },
    });
    if (r.count === 0) return { ok: false, error: 'nothing_open' };
    await writeAudit(tx, {
      ...base(actor),
      action: 'report.in_review',
      entityType: 'Question',
      entityId: q.id,
      after: { reports: r.count },
    });
    return { ok: true, changed: r.count };
  });
}

/**
 * Close every live report on the question as FIXED, REJECTED ("Not a mistake", OV-34) or DUPLICATE (OV-34). The note is
 * what the reporter reads; it is required for REJECTED and DUPLICATE. FIXED records the question's current version.
 */
export function resolveReports(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: ResolveInput,
  now: Date = new Date(),
): Promise<ReportActionResult<{ closed: number }>> {
  const note = input.note?.trim() ? input.note.trim() : null;
  return inTx<{ closed: number }>(prisma, actor, input.publicCode, async (tx, q) => {
    const r = await tx.mistakeReport.updateMany({
      where: { questionId: q.id, status: { in: [...LIVE] } },
      data: {
        status: input.outcome,
        resolvedById: actor.user.id,
        resolvedAt: now,
        resolutionNote: note,
        fixedInVersionId: input.outcome === 'FIXED' ? q.currentVersionId : null,
      },
    });
    if (r.count === 0) return { ok: false, error: 'nothing_open' };
    await writeAudit(tx, {
      ...base(actor),
      action: 'report.resolve',
      entityType: 'Question',
      entityId: q.id,
      after: { outcome: input.outcome, reports: r.count, versionId: q.currentVersionId },
    });
    return { ok: true, closed: r.count };
  });
}

/**
 * OV-35: hide a published question at once on a copyright concern (PRD C.8). Admin and Super Admin only. One transaction:
 * PUBLISHED -> HIDDEN_PENDING_REVIEW, the search row refreshed (so it leaves search and every public list), and the audit
 * row. The caller revalidates the public pages after the commit. Open reports stay open for the review.
 */
export async function hideQuestionForCopyright(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: { publicCode: string; note?: string },
): Promise<ReportActionResult<{ questionId: string }>> {
  if (!authorize(actor.user, 'question.hide').ok) return { ok: false, error: 'forbidden' };
  return prisma.$transaction(async (tx) => {
    const found = await tx.question.findUnique({
      where: { publicCode: input.publicCode },
      select: { id: true },
    });
    if (!found) return { ok: false as const, error: 'not_found' as const };
    await lockQuestion(tx, found.id);
    const q = await tx.question.findUniqueOrThrow({
      where: { id: found.id },
      select: { id: true, status: true },
    });
    if (q.status !== 'PUBLISHED') return { ok: false as const, error: 'not_published' as const };
    await tx.question.update({ where: { id: q.id }, data: { status: 'HIDDEN_PENDING_REVIEW' } });
    await refreshQuestionSearch(q.id, tx);
    await writeAudit(tx, {
      ...base(actor),
      action: 'question.hide',
      entityType: 'Question',
      entityId: q.id,
      before: { status: q.status },
      after: {
        status: 'HIDDEN_PENDING_REVIEW',
        reason: 'copyright',
        note: input.note?.trim() || null,
      },
    });
    return { ok: true as const, questionId: q.id };
  }, TX_OPTIONS);
}
