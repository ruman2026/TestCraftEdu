import { Prisma, uuidv7, type PrismaClient } from '@hsc/db';
import type { EmailJob } from '@hsc/runtime';
import { getDict } from '@/i18n';
import {
  approveInput,
  editPaymentInput,
  rejectInput,
  reopenInput,
  reverseInput,
  type RejectionReasonValue,
} from '@/dto/admin/payments';
import { authorize } from '../auth/authorize';
import type { ActorContext } from '../auth/actions';
import { invalidateUserCache } from '../auth/user-context';
import { enqueueEmail } from '../email/enqueue';
import { getLogger } from '../logger';
import { lockUser } from '../plans/limits';
import { planEntitlementWindow } from '../plans/stacking';

// Admin decisions on a manual bKash payment (PRD I.4, I.6, I.7, D.10): approve, reject, edit, reopen, reverse.
// Every command authorizes first (`payment.review`: Admin, Super Admin), validates its input with Zod, and does its
// reads and writes in ONE transaction under `SELECT … FOR UPDATE` on the payment row (then on the user row, in that
// order everywhere, so two decisions can never deadlock). `invalidateUserCache` runs after the transaction, whether it
// committed or not (clearing a cache is always safe). The student's in-app notice is written inside the transaction; the
// email is enqueued AFTER commit and its failure is swallowed: a decision never depends on the mail queue (PRD I.4).

export type PaymentCommandError =
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 400; code: 'BAD_REQUEST' }
  | { status: 422; code: 'OVERRIDE_REQUIRED' | 'NOTE_REQUIRED' | 'NO_CHANGE' | 'INVALID_PLAN' }
  | {
      status: 409;
      code:
        | 'ALREADY_APPROVED'
        | 'NOT_PENDING'
        | 'NOT_APPROVED'
        | 'NOT_REJECTED'
        | 'FIXED_END_PASSED'
        | 'PLAN_INVALID';
    }
  | { status: 409; code: 'TRX_HELD'; heldPaymentId: string | null };
export type PaymentCommandResult<T extends object = object> =
  ({ ok: true } & T) | ({ ok: false } & PaymentCommandError);

export interface Deps {
  /** Replaceable so a test can make the mail queue fail without touching pg-boss. */
  enqueueEmail?: (job: EmailJob) => Promise<void>;
  now?: () => Date;
}

type Tx = Prisma.TransactionClient;
const fail = (e: PaymentCommandError): { ok: false } & PaymentCommandError => ({ ok: false, ...e });

interface LockedPayment {
  id: string;
  userId: string;
  planId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVERSED';
  amountBdtClaimed: number;
  priceBdtSnapshot: number;
  trxId: string;
  method: 'BKASH_SEND_MONEY';
}

/** `SELECT … FOR UPDATE` on the payment (PRD I.4). The tagged template keeps every value a bound parameter. */
async function lockPayment(tx: Tx, paymentId: string): Promise<LockedPayment | null> {
  const rows = await tx.$queryRaw<LockedPayment[]>`
    SELECT "id", "userId", "planId", "status"::text AS "status", "amountBdtClaimed", "priceBdtSnapshot",
           "trxId", "method"::text AS "method"
    FROM "Payment" WHERE "id" = ${paymentId}::uuid FOR UPDATE`;
  return rows[0] ?? null;
}

type Outcome = 'APPROVED' | 'REJECTED' | 'REVERSED';

/** The student's in-app notice for a decision (placeholder copy, see the i18n note). Written inside the transaction. */
async function writeDecisionNotice(
  tx: Tx,
  actor: ActorContext,
  userId: string,
  outcome: Outcome,
  planNameBn: string,
  note: string | null,
  now: Date,
): Promise<void> {
  const c = getDict('bn').adminPayments.notice[outcome];
  const body = [c.body.replace('{plan}', planNameBn), note].filter(Boolean).join('\n');
  await tx.notice.create({
    data: {
      id: uuidv7(),
      title: c.title,
      body,
      audience: 'USER',
      audienceUserId: userId,
      startsAt: now,
      status: 'PUBLISHED',
      createdById: actor.user.id,
    },
    select: { id: true },
  });
}

/** After commit: queue the email when the address is verified. Never throws, never blocks the decision (PRD I.4). */
async function queueDecisionEmail(
  prisma: PrismaClient,
  deps: Deps,
  userId: string,
  outcome: Outcome,
  planNameBn: string,
  note: string | null,
): Promise<void> {
  try {
    const u = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, emailVerified: true },
    });
    if (!u?.emailVerified) return;
    await (deps.enqueueEmail ?? enqueueEmail)({
      kind: 'payment-status',
      to: u.email,
      outcome,
      planNameBn,
      ...(note ? { note } : {}),
    });
  } catch (e) {
    getLogger().error('payment status email not queued', {
      outcome,
      error: e instanceof Error ? e.name : 'unknown',
    });
  }
}

const planNameOf = async (tx: Tx | PrismaClient, planId: string): Promise<string> =>
  (await tx.plan.findUnique({ where: { id: planId }, select: { nameBn: true } }))?.nameBn ?? '';

function deny(actor: ActorContext): ({ ok: false } & PaymentCommandError) | null {
  return authorize(actor.user, 'payment.review').ok
    ? null
    : fail({ status: 403, code: 'FORBIDDEN' });
}

// ───────── approve ─────────

export async function approvePayment(
  prisma: PrismaClient,
  actor: ActorContext,
  paymentId: string,
  rawInput: unknown,
  deps: Deps = {},
): Promise<PaymentCommandResult<{ entitlementId: string; endsAt: Date }>> {
  const denied = deny(actor);
  if (denied) return denied;
  const input = approveInput.safeParse(rawInput ?? {});
  if (!input.success) return fail({ status: 400, code: 'BAD_REQUEST' });
  const now = (deps.now ?? (() => new Date()))();
  // A holder, not two `let`s: TypeScript cannot see assignments made inside the transaction callback.
  const done: { userId: string | null; planName: string } = { userId: null, planName: '' };
  try {
    const out = await prisma.$transaction(
      async (tx): Promise<PaymentCommandResult<{ entitlementId: string; endsAt: Date }>> => {
        const p = await lockPayment(tx, paymentId);
        if (!p) return fail({ status: 404, code: 'NOT_FOUND' });
        if (p.status === 'APPROVED') return fail({ status: 409, code: 'ALREADY_APPROVED' });
        if (p.status !== 'PENDING') return fail({ status: 409, code: 'NOT_PENDING' });
        // PRD I.4: claimed >= expected approves outright; less needs an override reason.
        const under = p.amountBdtClaimed < p.priceBdtSnapshot;
        const override = input.data.overrideReason?.trim() ?? '';
        if (under && override.length === 0) return fail({ status: 422, code: 'OVERRIDE_REQUIRED' });

        // The user row lock serialises two payments of ONE student approved at the same moment, so the second one
        // reads the first one's entitlement and stacks after it instead of overlapping (PRD I.6, D.10).
        await lockUser(tx, p.userId);
        const w = await planEntitlementWindow(tx, p.userId, p.planId, now);
        if (!w.ok)
          return fail({
            status: 409,
            code: w.code === 'FIXED_END_PASSED' ? 'FIXED_END_PASSED' : 'PLAN_INVALID',
          });

        const entitlementId = uuidv7();
        await tx.entitlement.create({
          data: {
            id: entitlementId,
            userId: p.userId,
            planId: p.planId,
            source: 'PAYMENT',
            paymentId: p.id,
            startsAt: w.startsAt,
            endsAt: w.endsAt,
            createdById: actor.user.id,
          },
          select: { id: true },
        });
        await tx.payment.update({
          where: { id: p.id },
          data: {
            status: 'APPROVED',
            reviewedById: actor.user.id,
            reviewedAt: now,
            approvalOverrideNote: under ? override : null,
          },
          select: { id: true },
        });
        await tx.paymentAuditLog.create({
          data: {
            id: uuidv7(),
            paymentId: p.id,
            action: 'APPROVED',
            actorId: actor.user.id,
            before: { status: 'PENDING' },
            after: {
              status: 'APPROVED',
              entitlementId,
              startsAt: w.startsAt.toISOString(),
              endsAt: w.endsAt.toISOString(),
              amountBdtClaimed: p.amountBdtClaimed,
              priceBdtSnapshot: p.priceBdtSnapshot,
            },
            note: under ? override : null,
            createdAt: now,
          },
          select: { id: true },
        });
        done.userId = p.userId;
        done.planName = await planNameOf(tx, p.planId);
        await writeDecisionNotice(tx, actor, p.userId, 'APPROVED', done.planName, null, now);
        return { ok: true, entitlementId, endsAt: w.endsAt };
      },
    );
    if (out.ok && done.userId)
      await queueDecisionEmail(prisma, deps, done.userId, 'APPROVED', done.planName, null);
    return out;
  } finally {
    if (done.userId) invalidateUserCache(done.userId);
  }
}

// ───────── reject ─────────

export async function rejectPayment(
  prisma: PrismaClient,
  actor: ActorContext,
  paymentId: string,
  rawInput: unknown,
  deps: Deps = {},
): Promise<PaymentCommandResult> {
  const denied = deny(actor);
  if (denied) return denied;
  const input = rejectInput.safeParse(rawInput);
  if (!input.success) return fail({ status: 400, code: 'BAD_REQUEST' });
  const reason: RejectionReasonValue = input.data.reason;
  const note = input.data.note?.trim() || null;
  if (reason === 'OTHER' && !note) return fail({ status: 422, code: 'NOTE_REQUIRED' });
  const now = (deps.now ?? (() => new Date()))();
  // A holder, not two `let`s: TypeScript cannot see assignments made inside the transaction callback.
  const done: { userId: string | null; planName: string } = { userId: null, planName: '' };
  const out = await prisma.$transaction(async (tx): Promise<PaymentCommandResult> => {
    const p = await lockPayment(tx, paymentId);
    if (!p) return fail({ status: 404, code: 'NOT_FOUND' });
    if (p.status !== 'PENDING') return fail({ status: 409, code: 'NOT_PENDING' });
    await tx.payment.update({
      where: { id: p.id },
      data: {
        status: 'REJECTED',
        rejectionReason: reason,
        rejectionNote: note,
        reviewedById: actor.user.id,
        reviewedAt: now,
      },
      select: { id: true },
    });
    await tx.paymentAuditLog.create({
      data: {
        id: uuidv7(),
        paymentId: p.id,
        action: 'REJECTED',
        actorId: actor.user.id,
        before: { status: 'PENDING' },
        after: { status: 'REJECTED', rejectionReason: reason },
        note,
        createdAt: now,
      },
      select: { id: true },
    });
    done.userId = p.userId;
    done.planName = await planNameOf(tx, p.planId);
    await writeDecisionNotice(tx, actor, p.userId, 'REJECTED', done.planName, note, now);
    return { ok: true };
  });
  if (out.ok && done.userId)
    await queueDecisionEmail(prisma, deps, done.userId, 'REJECTED', done.planName, note);
  return out;
}

// ───────── edit a pending payment ─────────

export async function editPendingPayment(
  prisma: PrismaClient,
  actor: ActorContext,
  paymentId: string,
  rawInput: unknown,
  deps: Deps = {},
): Promise<PaymentCommandResult> {
  const denied = deny(actor);
  if (denied) return denied;
  const input = editPaymentInput.safeParse(rawInput);
  if (!input.success) return fail({ status: 400, code: 'BAD_REQUEST' });
  const now = (deps.now ?? (() => new Date()))();
  return prisma.$transaction(async (tx): Promise<PaymentCommandResult> => {
    const p = await lockPayment(tx, paymentId);
    if (!p) return fail({ status: 404, code: 'NOT_FOUND' });
    if (p.status !== 'PENDING') return fail({ status: 409, code: 'NOT_PENDING' });

    const data: Prisma.PaymentUpdateInput = {};
    const before: Record<string, string | number> = {};
    const after: Record<string, string | number> = {};

    if (input.data.planCode !== undefined) {
      const plan = await tx.plan.findUnique({
        where: { code: input.data.planCode },
        select: {
          id: true,
          code: true,
          priceBdt: true,
          isFree: true,
          isPurchasable: true,
          status: true,
          audience: true,
        },
      });
      if (
        !plan ||
        plan.isFree ||
        !plan.isPurchasable ||
        plan.status !== 'ACTIVE' ||
        plan.audience !== 'STUDENT'
      )
        return fail({ status: 422, code: 'INVALID_PLAN' });
      if (plan.id !== p.planId) {
        const old = await tx.plan.findUnique({
          where: { id: p.planId },
          select: { code: true },
        });
        before['planCode'] = old?.code ?? '';
        after['planCode'] = plan.code;
        // The expected amount follows the plan the student is now buying, at its price today (the snapshot is the
        // price "shown at submission"; after an admin changes the plan there is no earlier price to honour).
        before['priceBdtSnapshot'] = p.priceBdtSnapshot;
        after['priceBdtSnapshot'] = plan.priceBdt;
        data.plan = { connect: { id: plan.id } };
        data.priceBdtSnapshot = plan.priceBdt;
      }
    }
    if (
      input.data.amountBdtClaimed !== undefined &&
      input.data.amountBdtClaimed !== p.amountBdtClaimed
    ) {
      before['amountBdtClaimed'] = p.amountBdtClaimed;
      after['amountBdtClaimed'] = input.data.amountBdtClaimed;
      data.amountBdtClaimed = input.data.amountBdtClaimed;
    }
    if (Object.keys(after).length === 0) return fail({ status: 422, code: 'NO_CHANGE' });

    await tx.payment.update({ where: { id: p.id }, data, select: { id: true } });
    await tx.paymentAuditLog.create({
      data: {
        id: uuidv7(),
        paymentId: p.id,
        action: 'EDITED',
        actorId: actor.user.id,
        before,
        after,
        note: input.data.note?.trim() || null,
        createdAt: now,
      },
      select: { id: true },
    });
    return { ok: true };
  });
}

// ───────── reopen a rejected payment ─────────

export async function reopenPayment(
  prisma: PrismaClient,
  actor: ActorContext,
  paymentId: string,
  rawInput: unknown,
  deps: Deps = {},
): Promise<PaymentCommandResult> {
  const denied = deny(actor);
  if (denied) return denied;
  const input = reopenInput.safeParse(rawInput ?? {});
  if (!input.success) return fail({ status: 400, code: 'BAD_REQUEST' });
  const now = (deps.now ?? (() => new Date()))();
  try {
    return await prisma.$transaction(async (tx): Promise<PaymentCommandResult> => {
      const p = await lockPayment(tx, paymentId);
      if (!p) return fail({ status: 404, code: 'NOT_FOUND' });
      if (p.status !== 'REJECTED') return fail({ status: 409, code: 'NOT_REJECTED' });
      const prev = await tx.payment.findUniqueOrThrow({
        where: { id: p.id },
        select: { rejectionReason: true, rejectionNote: true },
      });
      // payment_active_trx_unique decides: if another PENDING/APPROVED payment holds this transaction id, this UPDATE
      // raises P2002 and the whole transaction rolls back (handled below, after the rollback).
      await tx.payment.update({
        where: { id: p.id },
        data: {
          status: 'PENDING',
          rejectionReason: null,
          rejectionNote: null,
          reviewedById: null,
          reviewedAt: null,
        },
        select: { id: true },
      });
      await tx.paymentAuditLog.create({
        data: {
          id: uuidv7(),
          paymentId: p.id,
          action: 'REOPENED',
          actorId: actor.user.id,
          before: { status: 'REJECTED', rejectionReason: prev.rejectionReason ?? '' },
          after: { status: 'PENDING' },
          note: input.data.note?.trim() || null,
          createdAt: now,
        },
        select: { id: true },
      });
      return { ok: true };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const p = await prisma.payment.findUnique({
        where: { id: paymentId },
        select: { method: true, trxId: true },
      });
      const held = p
        ? await prisma.payment.findFirst({
            where: {
              method: p.method,
              trxId: p.trxId,
              status: { in: ['PENDING', 'APPROVED'] },
              id: { not: paymentId },
            },
            select: { id: true },
          })
        : null;
      return fail({ status: 409, code: 'TRX_HELD', heldPaymentId: held?.id ?? null });
    }
    throw e;
  }
}

// ───────── reverse an approved payment ─────────

export async function reversePayment(
  prisma: PrismaClient,
  actor: ActorContext,
  paymentId: string,
  rawInput: unknown,
  deps: Deps = {},
): Promise<PaymentCommandResult> {
  const denied = deny(actor);
  if (denied) return denied;
  const input = reverseInput.safeParse(rawInput);
  if (!input.success) return fail({ status: 400, code: 'BAD_REQUEST' });
  const reason = input.data.reason;
  const now = (deps.now ?? (() => new Date()))();
  // A holder, not two `let`s: TypeScript cannot see assignments made inside the transaction callback.
  const done: { userId: string | null; planName: string } = { userId: null, planName: '' };
  try {
    const out = await prisma.$transaction(async (tx): Promise<PaymentCommandResult> => {
      const p = await lockPayment(tx, paymentId);
      if (!p) return fail({ status: 404, code: 'NOT_FOUND' });
      if (p.status !== 'APPROVED') return fail({ status: 409, code: 'NOT_APPROVED' });
      await lockUser(tx, p.userId);
      // Only the entitlement this payment bought is revoked. Entitlements stacked after it are not shifted: PRD I.4
      // says "revokes the linked entitlement", and no rule exists for re-flowing the rest.
      const ent = await tx.entitlement.findUnique({
        where: { paymentId: p.id },
        select: { id: true, status: true },
      });
      if (ent && ent.status === 'ACTIVE') {
        await tx.entitlement.update({
          where: { id: ent.id },
          data: { status: 'REVOKED', revokedReason: reason },
          select: { id: true },
        });
      }
      await tx.payment.update({
        where: { id: p.id },
        data: { status: 'REVERSED', reviewedById: actor.user.id, reviewedAt: now },
        select: { id: true },
      });
      await tx.paymentAuditLog.create({
        data: {
          id: uuidv7(),
          paymentId: p.id,
          action: 'REVERSED',
          actorId: actor.user.id,
          before: { status: 'APPROVED', entitlementStatus: ent?.status ?? 'NONE' },
          after: { status: 'REVERSED', entitlementStatus: ent ? 'REVOKED' : 'NONE' },
          note: reason,
          createdAt: now,
        },
        select: { id: true },
      });
      done.userId = p.userId;
      done.planName = await planNameOf(tx, p.planId);
      await writeDecisionNotice(tx, actor, p.userId, 'REVERSED', done.planName, null, now);
      return { ok: true };
    });
    if (out.ok && done.userId)
      await queueDecisionEmail(prisma, deps, done.userId, 'REVERSED', done.planName, null);
    return out;
  } finally {
    if (done.userId) invalidateUserCache(done.userId);
  }
}
