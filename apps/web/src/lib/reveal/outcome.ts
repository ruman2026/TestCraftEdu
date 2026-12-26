import { z } from 'zod';
import { planLimitSchema, type PlanLimitBody } from '@/dto/plans/limit';
import { revealSchema, type RevealDTO } from '@/dto/student/reveal';

// What the question page shows after `POST /api/questions/[publicCode]/reveal` (PRD K.3, K.4, K.7; DESIGN_SYSTEM
// §4.4.1). Pure, so every branch is unit-tested. Branches on the response `code`, not the status alone: a 429 is
// either the guest daily limit (OV-09 sheet) or the signed-in rate limit (inline "try again later").

export type RevealView =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'revealed'; data: RevealDTO }
  /** 409 IN_EXAM: inline lock notice, no modal. */
  | { kind: 'in-exam' }
  /** 429 GUEST_LIMIT_REACHED: OV-09 bottom sheet. */
  | { kind: 'guest-limit' }
  /** 401 LOGIN_REQUIRED (a guest asked for a CQ answer): OV-10 bottom sheet. */
  | { kind: 'login-required' }
  /** 429 RATE_LIMITED (signed-in hourly limit). */
  | { kind: 'rate-limited' }
  /** 403 PLAN_LIMIT: this CQ answer is Premium-only (P2-S10a). OV-12. */
  | { kind: 'plan-limit'; body: PlanLimitBody }
  /** The reveal answers for a newer version than the cached page shows: never highlight a possibly wrong option. */
  | { kind: 'changed' }
  | { kind: 'error' };

const errorBody = z.object({ code: z.string().max(64) });

export function revealOutcome(
  status: number,
  body: unknown,
  page: { publicCode: string; versionNo: number; type: 'MCQ' | 'CQ' },
): RevealView {
  const code = errorBody.safeParse(body).data?.code;
  switch (status) {
    case 200: {
      const r = revealSchema.safeParse(body);
      if (!r.success || r.data.publicCode !== page.publicCode || r.data.type !== page.type)
        return { kind: 'error' };
      if (r.data.versionNo !== page.versionNo) return { kind: 'changed' };
      return { kind: 'revealed', data: r.data };
    }
    case 401:
      return { kind: 'login-required' };
    case 403: {
      const l = planLimitSchema.safeParse(body);
      return l.success ? { kind: 'plan-limit', body: l.data } : { kind: 'error' };
    }
    case 409:
      return code === 'IN_EXAM' ? { kind: 'in-exam' } : { kind: 'error' };
    case 429:
      return code === 'GUEST_LIMIT_REACHED' ? { kind: 'guest-limit' } : { kind: 'rate-limited' };
    default:
      return { kind: 'error' };
  }
}

/** `?reveal=` on return from sign-in (OV-09 / OV-10): `mcq`, or the CQ part the student tapped. */
export const REVEAL_PARAM = 'reveal';
const CQ_LABELS = ['KA', 'KHA', 'GA', 'GHA'] as const;
export type CqLabel = (typeof CQ_LABELS)[number];

export function parseRevealParam(v: string | null): { cq: CqLabel | null } | null {
  if (v === 'mcq') return { cq: null };
  return (CQ_LABELS as readonly string[]).includes(v ?? '') ? { cq: v as CqLabel } : null;
}
