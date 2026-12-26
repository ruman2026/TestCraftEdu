import type { PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import { planLimitSchema, type PlanLimitBody } from '@/dto/plans/limit';
import { revealSelect, toRevealDTO, type RevealDTO } from '@/dto/student/reveal';
import { authorize, type AuthUser } from '../auth/authorize';
import { bypassesGating, cqAnswersGated } from '../gating/preview';
import { consumeGuestReveal, loadGuestLimits, type GuestIdentity } from './guest-limits';

// Reveal service (PRD K.7, K.3, L.2). Order matters: 404 (not publicly visible) -> authorize -> 409 IN_EXAM (signed-in)
// or 401 CQ gate (guest) -> load the answer -> guest daily limits. Only a successful reveal consumes guest quota.

export type RevealOutcome =
  | { status: 200; body: RevealDTO }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 409; code: 'IN_EXAM' }
  /** A CQ answer in a chapter whose free preview is below 100%: Premium only (P2-S10a). Guests get it too (no sign-in helps). */
  | { status: 403; code: 'PLAN_LIMIT'; body: PlanLimitBody }
  | { status: 429; code: 'GUEST_LIMIT_REACHED' };

const CQ_PAYWALL: PlanLimitBody = planLimitSchema.parse({
  code: 'PLAN_LIMIT',
  featureKey: 'CQ_ANSWER_VIEW',
  limit: null,
  used: 0,
  reason: 'NOT_INCLUDED',
});

export interface RevealCaller {
  user: AuthUser | null;
  /** Required for guests. */
  guest: GuestIdentity | null;
  ipScopeKey: string;
}

/** Does the user have an open attempt that contains this question? Attempts pin their own items (PRD G.7). */
export async function hasOpenAttemptWith(
  prisma: PrismaClient,
  userId: string,
  questionId: string,
): Promise<boolean> {
  const hit = await prisma.attemptItem.findFirst({
    where: { questionId, attempt: { userId, status: 'IN_PROGRESS' } },
    select: { id: true },
  });
  return hit !== null;
}

export async function revealQuestion(
  prisma: PrismaClient,
  publicCode: string,
  caller: RevealCaller,
  now: Date = new Date(),
): Promise<RevealOutcome> {
  const visible = await prisma.question.findFirst({
    where: { publicCode, ...PUBLIC_QUESTION_WHERE },
    select: { id: true, type: true },
  });
  if (!visible) return { status: 404, code: 'NOT_FOUND' };

  const decision = authorize(caller.user, 'content.browse');
  if (!decision.ok) return { status: 403, code: 'FORBIDDEN' };

  if (caller.user && (await hasOpenAttemptWith(prisma, caller.user.id, visible.id)))
    return { status: 409, code: 'IN_EXAM' };

  // Free preview (P2-S10a): CQ stems and sub-questions stay public for search engines, but their answers belong to
  // Premium (and staff) unless the question sits in a chapter that is fully free. After IN_EXAM, before the guest rules.
  if (
    visible.type === 'CQ' &&
    !(await bypassesGating(prisma, caller.user)) &&
    (await cqAnswersGated(prisma, visible.id))
  )
    return { status: 403, code: 'PLAN_LIMIT', body: CQ_PAYWALL };
  if (!caller.user && visible.type === 'CQ') return { status: 401, code: 'LOGIN_REQUIRED' }; // PRD K.3

  const row = await prisma.question.findUnique({ where: { id: visible.id }, select: revealSelect });
  const dto = row ? toRevealDTO(row) : null;
  if (!dto) return { status: 404, code: 'NOT_FOUND' };

  if (!caller.user) {
    if (!caller.guest) return { status: 401, code: 'LOGIN_REQUIRED' };
    const used = await consumeGuestReveal(prisma, {
      deviceId: caller.guest.deviceId,
      ipScopeKey: caller.ipScopeKey,
      now,
      limits: await loadGuestLimits(prisma),
    });
    if (!used.allowed) return { status: 429, code: 'GUEST_LIMIT_REACHED' };
  }
  return { status: 200, body: dto };
}
