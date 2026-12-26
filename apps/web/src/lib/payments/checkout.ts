import type { PrismaClient } from '@hsc/db';
import { checkoutSchema, type CheckoutDTO } from '@/dto/plans/payments';
import { authorize, type AuthUser } from '../auth/authorize';
import { textSetting } from '../settings/registry';
import { hasPaidBefore, hasPendingFirstTimePayment } from './first-time';

// STU-16 data (PRD I.3): the plan, the active receiving number, the student's own reference code, and whether their
// email is verified, all read from the database now (the session's cached flag may be a minute old).

export const VERIFY_ETA_KEY = 'paymentVerificationEta';

export type CheckoutOutcome =
  | { status: 200; body: CheckoutDTO }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' }
  /** Retired, hidden, free or unknown: STU-16 shows "this plan cannot be bought" with a way back to Pricing. */
  | { status: 409; code: 'PLAN_UNAVAILABLE' }
  /** A first-time offer for a student who has already paid, or who already has one waiting for review (P2-S10a). */
  | { status: 409; code: 'FIRST_TIME_ONLY' | 'FIRST_TIME_PENDING' };

export async function loadCheckout(
  prisma: PrismaClient,
  user: AuthUser | null,
  planCode: string,
): Promise<CheckoutOutcome> {
  const d = authorize(user, 'payment.submit');
  if (!d.ok || !user)
    return d.ok || d.reason === 'unauthenticated'
      ? { status: 401, code: 'LOGIN_REQUIRED' }
      : { status: 403, code: 'FORBIDDEN' };
  const [plan, account, me, eta] = await Promise.all([
    prisma.plan.findUnique({
      where: { code: planCode },
      select: {
        code: true,
        nameBn: true,
        nameEn: true,
        priceBdt: true,
        durationDays: true,
        fixedEndAt: true,
        isFree: true,
        isPurchasable: true,
        status: true,
        audience: true,
        firstTimeOnly: true,
      },
    }),
    prisma.paymentReceivingAccount.findFirst({
      where: { method: 'BKASH_SEND_MONEY', isActive: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { msisdn: true, label: true },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { referenceCode: true, emailVerified: true },
    }),
    prisma.appSetting.findUnique({ where: { key: VERIFY_ETA_KEY }, select: { value: true } }),
  ]);
  if (!me) return { status: 401, code: 'LOGIN_REQUIRED' };
  if (
    !plan ||
    plan.status !== 'ACTIVE' ||
    !plan.isPurchasable ||
    plan.isFree ||
    plan.audience !== 'STUDENT'
  )
    return { status: 409, code: 'PLAN_UNAVAILABLE' };
  if (plan.firstTimeOnly) {
    if (await hasPaidBefore(prisma, user.id)) return { status: 409, code: 'FIRST_TIME_ONLY' };
    if (await hasPendingFirstTimePayment(prisma, user.id))
      return { status: 409, code: 'FIRST_TIME_PENDING' };
  }
  const etaText = textSetting('paymentVerificationEta').safeParse(eta?.value);
  return {
    status: 200,
    body: checkoutSchema.parse({
      plan: {
        code: plan.code,
        nameBn: plan.nameBn,
        nameEn: plan.nameEn,
        priceBdt: plan.priceBdt,
        durationDays: plan.durationDays,
        fixedEndAt: plan.fixedEndAt?.toISOString() ?? null,
      },
      account,
      referenceCode: me.referenceCode,
      emailVerified: me.emailVerified,
      etaText: etaText.success ? etaText.data : null,
    }),
  };
}
