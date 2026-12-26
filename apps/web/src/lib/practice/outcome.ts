import { z } from 'zod';
import { planLimitSchema, type PlanLimitBody } from '@/dto/plans/limit';
import { practiceCheckSchema, type PracticeCheckDTO } from '@/dto/student/practice-check';
import { practiceSessionSchema, type PracticeSessionDTO } from '@/dto/student/practice-session';

// What STU-02 and PUB-07 show after POST /api/practice/check, and STU-02 after GET /api/practice/session. Pure, so
// every branch is unit-tested. Branches on the response `code`: a 429 is the guest day budget (OV-09 sheet) or the
// signed-in hourly limit (inline "try again later").

export type CheckView =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'checked'; data: PracticeCheckDTO }
  /** 409 IN_EXAM: inline lock notice (§4.4.1). */
  | { kind: 'in-exam' }
  /** 429 GUEST_LIMIT_REACHED: OV-09. */
  | { kind: 'guest-limit' }
  | { kind: 'rate-limited' }
  /** 409 PLAN_LIMIT: the Free daily allowance of practice checks is used up (P2-S10a, OV-12). */
  | { kind: 'plan-limit'; body: PlanLimitBody }
  /** 409 VERSION_CHANGED: the question was edited after the page loaded; never grade against a stale screen. */
  | { kind: 'changed' }
  | { kind: 'error' };

const errorBody = z.object({ code: z.string().max(64) });

export function checkOutcome(
  status: number,
  body: unknown,
  asked: { publicCode: string; versionNo: number; selectedPosition: number },
): CheckView {
  const code = errorBody.safeParse(body).data?.code;
  switch (status) {
    case 200: {
      const r = practiceCheckSchema.safeParse(body);
      if (
        !r.success ||
        r.data.publicCode !== asked.publicCode ||
        r.data.selectedPosition !== asked.selectedPosition
      )
        return { kind: 'error' };
      if (r.data.versionNo !== asked.versionNo) return { kind: 'changed' };
      return { kind: 'checked', data: r.data };
    }
    case 409: {
      if (code === 'PLAN_LIMIT') {
        const l = planLimitSchema.safeParse(body);
        return l.success ? { kind: 'plan-limit', body: l.data } : { kind: 'error' };
      }
      return code === 'IN_EXAM'
        ? { kind: 'in-exam' }
        : code === 'VERSION_CHANGED'
          ? { kind: 'changed' }
          : { kind: 'error' };
    }
    case 429:
      return code === 'GUEST_LIMIT_REACHED' ? { kind: 'guest-limit' } : { kind: 'rate-limited' };
    default:
      return { kind: 'error' };
  }
}

export type SessionView =
  | { kind: 'loading' }
  | { kind: 'ready'; data: PracticeSessionDTO }
  | { kind: 'empty'; data: PracticeSessionDTO }
  | { kind: 'guest-limit' }
  /** 401: My Mistakes / Bookmarks practice needs an account (OV-10). */
  | { kind: 'login-required' }
  | { kind: 'not-found' }
  /** 409 PLAN_LIMIT: the Free daily allowance of mistake-practice sessions is used up (OV-12). */
  | { kind: 'plan-limit'; body: PlanLimitBody }
  | { kind: 'rate-limited' }
  | { kind: 'error'; referenceId: string };

export function sessionOutcome(status: number, body: unknown, referenceId: string): SessionView {
  const code = errorBody.safeParse(body).data?.code;
  switch (status) {
    case 200: {
      const r = practiceSessionSchema.safeParse(body);
      if (!r.success) return { kind: 'error', referenceId };
      return r.data.items.length === 0
        ? { kind: 'empty', data: r.data }
        : { kind: 'ready', data: r.data };
    }
    case 401:
      return { kind: 'login-required' };
    case 404:
      return { kind: 'not-found' };
    case 409: {
      const l = planLimitSchema.safeParse(body);
      return l.success ? { kind: 'plan-limit', body: l.data } : { kind: 'error', referenceId };
    }
    case 429:
      return code === 'GUEST_LIMIT_REACHED' ? { kind: 'guest-limit' } : { kind: 'rate-limited' };
    default:
      return { kind: 'error', referenceId };
  }
}

/** Number correct of the questions checked in this session (end summary "২০টির মধ্যে ১৪টি ঠিক"). */
export function sessionScore(results: ReadonlyMap<string, PracticeCheckDTO>): {
  checked: number;
  correct: number;
} {
  let correct = 0;
  for (const r of results.values()) if (r.isCorrect) correct++;
  return { checked: results.size, correct };
}
