import { Prisma, uuidv7, type PrismaClient } from '@hsc/db';
import {
  submittedPaymentSchema,
  type SubmitPaymentInput,
  type SubmittedPaymentDTO,
} from '@/dto/plans/payments';
import { authorize, type AuthUser } from '../auth/authorize';
import { lockUser } from '../plans/limits';
import { settingDefault } from '../settings/registry';
import { hasPaidBefore, hasPendingFirstTimePayment } from './first-time';
import { readNumberSetting } from '../settings/read';
import { normalizeAmountBdt, normalizeMsisdn, normalizeTrxId } from './normalize';

// A student submits a manual bKash Send Money payment (PRD I.3, I.5, D.10). Everything that must hold is re-read from the
// database inside one transaction under a row lock on the user, so a double tap, two tabs, or two students racing for
// one transaction id can never produce two PENDING rows: the partial unique index `payment_active_trx_unique`
// ("one PENDING/APPROVED payment per (method, trxId)") is the last line, and a rejected or reversed trxId is free again.

/** The default of the `pendingPaymentsMax` setting (ADM-25, PRD J.12 "pending limit"); the live cap is read per submission. */
export const MAX_PENDING_PAYMENTS = settingDefault('pendingPaymentsMax');
const METHOD = 'BKASH_SEND_MONEY' as const;

type Fail<S extends number, C extends string, X extends object = object> = {
  status: S;
  code: C;
} & X;
export type SubmitOutcome =
  | { status: 200 | 201; body: SubmittedPaymentDTO }
  | Fail<401, 'LOGIN_REQUIRED'>
  | Fail<403, 'FORBIDDEN' | 'EMAIL_UNVERIFIED'>
  | Fail<400, 'BAD_REQUEST'>
  | Fail<422, 'INVALID_FIELDS', { fields: ('senderMsisdn' | 'trxId' | 'amountBdt')[] }>
  | Fail<
      409,
      | 'PLAN_UNAVAILABLE'
      | 'DUPLICATE_TRX'
      | 'PENDING_CAP'
      | 'FIRST_TIME_ONLY'
      | 'FIRST_TIME_PENDING'
    >
  | Fail<503, 'PAYMENTS_UNAVAILABLE'>;

interface Ctx {
  /** The client's `Idempotency-Key` header, already validated as a UUID, or null. */
  idempotencyKey: string | null;
  /** HMAC of the client IP (never the address itself, PRD L.9). */
  ipHash: string | null;
  now?: Date;
}

const paymentSelect = {
  id: true,
  userId: true,
  status: true,
  trxId: true,
  amountBdtClaimed: true,
  submittedAt: true,
  plan: { select: { code: true } },
} as const satisfies Prisma.PaymentSelect;
type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof paymentSelect }>;

const toBody = (p: PaymentRow, created: boolean): SubmittedPaymentDTO =>
  submittedPaymentSchema.parse({
    id: p.id,
    status: p.status,
    planCode: p.plan.code,
    amountBdt: p.amountBdtClaimed,
    trxId: p.trxId,
    submittedAt: p.submittedAt.toISOString(),
    created,
  });

export async function submitPayment(
  prisma: PrismaClient,
  user: AuthUser | null,
  input: SubmitPaymentInput,
  ctx: Ctx,
): Promise<SubmitOutcome> {
  const d = authorize(user, 'payment.submit');
  if (!d.ok || !user)
    return d.ok || d.reason === 'unauthenticated'
      ? { status: 401, code: 'LOGIN_REQUIRED' }
      : { status: 403, code: 'FORBIDDEN' };
  const now = ctx.now ?? new Date();

  const senderMsisdn = normalizeMsisdn(input.senderMsisdn);
  const trxId = normalizeTrxId(input.trxId);
  const amount = normalizeAmountBdt(input.amountBdt);
  const bad = [
    ...(senderMsisdn ? [] : (['senderMsisdn'] as const)),
    ...(trxId ? [] : (['trxId'] as const)),
    ...(amount ? [] : (['amountBdt'] as const)),
  ];
  if (bad.length > 0 || !senderMsisdn || !trxId || !amount)
    return { status: 422, code: 'INVALID_FIELDS', fields: bad };

  // The session's cached user may be up to 60 s old: a student who has just verified their email must not hit the
  // gate again, so the verified flag and status are read from the database here (PRD I.6).
  const me = await prisma.user.findUnique({
    where: { id: user.id },
    select: { emailVerified: true, status: true, referenceCode: true },
  });
  if (!me || me.status !== 'ACTIVE') return { status: 403, code: 'FORBIDDEN' };
  if (!me.emailVerified) return { status: 403, code: 'EMAIL_UNVERIFIED' };

  // Same client key, same student: the same answer as the first call, never a second payment (PRD I.5).
  if (ctx.idempotencyKey) {
    const prior = await prisma.payment.findUnique({
      where: { idempotencyKey: ctx.idempotencyKey },
      select: paymentSelect,
    });
    if (prior)
      return prior.userId === user.id ? ok(prior, false) : { status: 400, code: 'BAD_REQUEST' };
  }

  const plan = await prisma.plan.findUnique({
    where: { code: input.planCode },
    select: {
      id: true,
      priceBdt: true,
      isFree: true,
      isPurchasable: true,
      status: true,
      audience: true,
      firstTimeOnly: true,
    },
  });
  if (
    !plan ||
    plan.status !== 'ACTIVE' ||
    !plan.isPurchasable ||
    plan.isFree ||
    plan.audience !== 'STUDENT'
  )
    return { status: 409, code: 'PLAN_UNAVAILABLE' };
  const account = await prisma.paymentReceivingAccount.findFirst({
    where: { method: METHOD, isActive: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true },
  });
  if (!account) return { status: 503, code: 'PAYMENTS_UNAVAILABLE' };

  const attempt = async (): Promise<SubmitOutcome> =>
    prisma.$transaction(async (tx): Promise<SubmitOutcome> => {
      await lockUser(tx, user.id);
      // Resubmitting my own still-pending transaction id answers with that payment, not an error (PRD I.5).
      const held = await tx.payment.findFirst({
        where: { method: METHOD, trxId, status: { in: ['PENDING', 'APPROVED'] } },
        select: paymentSelect,
      });
      if (held)
        return held.userId === user.id && held.status === 'PENDING'
          ? ok(held, false)
          : { status: 409, code: 'DUPLICATE_TRX' };
      // A first-time offer is for a student who has never paid, and for one payment at a time (P2-S10a). After the
      // `held` lookup on purpose: resubmitting my own pending transaction id still answers with that payment.
      if (plan.firstTimeOnly) {
        if (await hasPaidBefore(tx, user.id)) return { status: 409, code: 'FIRST_TIME_ONLY' };
        if (await hasPendingFirstTimePayment(tx, user.id))
          return { status: 409, code: 'FIRST_TIME_PENDING' };
      }
      const pending = await tx.payment.count({ where: { userId: user.id, status: 'PENDING' } });
      if (pending >= (await readNumberSetting(tx, 'pendingPaymentsMax')))
        return { status: 409, code: 'PENDING_CAP' };

      const id = uuidv7();
      const created = await tx.payment.create({
        data: {
          id,
          userId: user.id,
          planId: plan.id,
          method: METHOD,
          receivingAccountId: account.id,
          priceBdtSnapshot: plan.priceBdt,
          amountBdtClaimed: amount,
          senderMsisdn,
          trxId,
          userReferenceCode: me.referenceCode,
          idempotencyKey: ctx.idempotencyKey,
          status: 'PENDING',
          submittedAt: now,
          ipHash: ctx.ipHash,
        },
        select: paymentSelect,
      });
      await tx.paymentAuditLog.create({
        data: {
          id: uuidv7(),
          paymentId: id,
          action: 'SUBMITTED',
          actorId: user.id,
          after: {
            planCode: input.planCode,
            priceBdtSnapshot: plan.priceBdt,
            amountBdtClaimed: amount,
          },
          createdAt: now,
        },
        select: { id: true },
      });
      return ok(created, true);
    });

  try {
    return await attempt();
  } catch (e) {
    // payment_active_trx_unique (or the idempotency key) fired: another submission won the race. The transaction is
    // already rolled back, so look at who holds the transaction id now.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const held = await prisma.payment.findFirst({
        where: { method: METHOD, trxId, status: { in: ['PENDING', 'APPROVED'] } },
        select: paymentSelect,
      });
      if (held)
        return held.userId === user.id && held.status === 'PENDING'
          ? ok(held, false)
          : { status: 409, code: 'DUPLICATE_TRX' };
      if (ctx.idempotencyKey) {
        const prior = await prisma.payment.findUnique({
          where: { idempotencyKey: ctx.idempotencyKey },
          select: paymentSelect,
        });
        if (prior && prior.userId === user.id) return ok(prior, false);
      }
    }
    throw e;
  }
}

const ok = (p: PaymentRow, created: boolean): SubmitOutcome => ({
  status: created ? 201 : 200,
  body: toBody(p, created),
});
