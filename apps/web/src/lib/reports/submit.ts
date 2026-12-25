import { createHmac } from 'node:crypto';
import { Prisma, uuidv7, type PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import type { ReportInput, ReportResultDTO } from '@/dto/student/reports';
import { authorize, type AuthUser } from '../auth/authorize';
import { reportLimits, type ReportLimits } from './limits';

// Submit a mistake report (PRD C.8, L.4). Order: authorize -> rate limit -> the question must be publicly visible (a hidden
// or draft question is 404, so a report can never be used to probe unpublished codes) -> merge into the reporter's live
// report on that question, else create. Merging is "one live (OPEN or IN_REVIEW) row per reporter and question": the
// partial unique indexes in migration 0012 hold under concurrency, and a lost race re-reads and merges.

export type SubmitOutcome =
  | { status: 200; body: ReportResultDTO }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 429; code: 'RATE_LIMITED'; retryAfterSeconds: number; signedIn: boolean };

export interface ReportCaller {
  user: AuthUser | null;
  /** Required for guests: HMAC of the signed device id (never the raw id). */
  guestFingerprint: string | null;
  /** HMAC of the guest's IP range. */
  ipScopeKey: string;
}

/** The stored guest identity: an HMAC of the device id, so the table never holds a cookie value. */
export function guestFingerprintOf(secret: string, deviceId: string): string {
  return createHmac('sha256', secret).update(`hsc:guest-report:v1:${deviceId}`).digest('hex');
}

const LIVE = ['OPEN', 'IN_REVIEW'] as const;

export async function submitReport(
  prisma: PrismaClient,
  input: ReportInput,
  caller: ReportCaller,
  limits: ReportLimits = reportLimits,
): Promise<SubmitOutcome> {
  if (!authorize(caller.user, 'content.browse').ok) return { status: 403, code: 'FORBIDDEN' };
  const signedIn = caller.user !== null;

  const limit = caller.user
    ? limits.user(caller.user.id)
    : limits.guest(caller.guestFingerprint ?? caller.ipScopeKey, caller.ipScopeKey);
  if (!limit.allowed)
    return {
      status: 429,
      code: 'RATE_LIMITED',
      retryAfterSeconds: limit.retryAfterSeconds,
      signedIn,
    };
  if (!caller.user && !caller.guestFingerprint) return { status: 403, code: 'FORBIDDEN' };

  const question = await prisma.question.findFirst({
    where: { publicCode: input.publicCode, ...PUBLIC_QUESTION_WHERE },
    select: { id: true, currentVersionId: true },
  });
  if (!question?.currentVersionId) return { status: 404, code: 'NOT_FOUND' };

  const comment = input.comment?.trim() ? input.comment.trim() : null;
  const reporter = caller.user
    ? { userId: caller.user.id }
    : { guestFingerprint: caller.guestFingerprint };
  const liveWhere = { questionId: question.id, ...reporter, status: { in: [...LIVE] } };

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await prisma.mistakeReport.findFirst({
      where: liveWhere,
      select: { id: true },
    });
    if (existing) {
      // Merge: the latest category wins; a new comment replaces the old one, no comment keeps it. The version pinned
      // when the report was first filed stays (history is never rewritten).
      const merged = await prisma.mistakeReport.updateMany({
        where: { id: existing.id, status: { in: [...LIVE] } },
        data: { category: input.category, ...(comment === null ? {} : { comment }) },
      });
      if (merged.count === 1) return { status: 200, body: { ok: true, merged: true, signedIn } };
      continue; // resolved a moment ago: file a fresh report
    }
    try {
      await prisma.mistakeReport.create({
        data: {
          id: uuidv7(),
          questionId: question.id,
          questionVersionId: question.currentVersionId,
          ...reporter,
          category: input.category,
          comment,
        },
      });
      return { status: 200, body: { ok: true, merged: false, signedIn } };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue; // lost the race: merge
      throw e;
    }
  }
  throw new Error('report_contention'); // three lost races in a row cannot happen with one live row per reporter
}
