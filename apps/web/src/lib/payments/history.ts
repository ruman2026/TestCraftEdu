import type { PrismaClient } from '@hsc/db';
import {
  PAYMENT_HISTORY_PAGE_SIZE,
  paymentHistorySchema,
  type PaymentHistoryDTO,
} from '@/dto/plans/payments';
import { authorize, type AuthUser } from '../auth/authorize';
import { decodePersonalCursor, encodePersonalCursor } from '../personal/rows';

// STU-17 (PRD I.3, I.4): the student's own payments, newest first, keyset-paginated (20). Only their own rows are ever
// selected (the where clause is the owner check), and the select is explicit: no receiving account, reviewer, audit
// trail, IP hash or internal note leaves the server. `rejectionNote` is the admin's note meant for the student.

export type HistoryOutcome =
  | { status: 200; body: PaymentHistoryDTO }
  | { status: 400; code: 'BAD_CURSOR' }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

export async function loadMyPayments(
  prisma: PrismaClient,
  user: AuthUser | null,
  cursorIn?: string,
): Promise<HistoryOutcome> {
  const d = authorize(user, 'payment.submit');
  if (!d.ok || !user)
    return d.ok || d.reason === 'unauthenticated'
      ? { status: 401, code: 'LOGIN_REQUIRED' }
      : { status: 403, code: 'FORBIDDEN' };
  const cursor = cursorIn === undefined ? null : decodePersonalCursor(cursorIn);
  if (cursorIn !== undefined && !cursor) return { status: 400, code: 'BAD_CURSOR' };

  const rows = await prisma.payment.findMany({
    where: {
      userId: user.id,
      ...(cursor
        ? {
            OR: [
              { submittedAt: { lt: new Date(cursor.t) } },
              { submittedAt: new Date(cursor.t), id: { lt: cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    take: PAYMENT_HISTORY_PAGE_SIZE + 1,
    select: {
      id: true,
      status: true,
      trxId: true,
      amountBdtClaimed: true,
      rejectionReason: true,
      rejectionNote: true,
      submittedAt: true,
      plan: {
        select: {
          code: true,
          nameBn: true,
          nameEn: true,
          status: true,
          isPurchasable: true,
          isFree: true,
        },
      },
      entitlement: { select: { endsAt: true, status: true } },
    },
  });
  const page = rows.slice(0, PAYMENT_HISTORY_PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    status: 200,
    body: paymentHistorySchema.parse({
      items: page.map((p) => ({
        id: p.id,
        planCode: p.plan.code,
        planNameBn: p.plan.nameBn,
        planNameEn: p.plan.nameEn,
        amountBdt: p.amountBdtClaimed,
        trxId: p.trxId,
        status: p.status,
        rejectionReason: p.status === 'REJECTED' ? p.rejectionReason : null,
        rejectionNote: p.status === 'REJECTED' ? (p.rejectionNote ?? null) : null,
        submittedAt: p.submittedAt.toISOString(),
        entitlementEndsAt:
          p.status === 'APPROVED' && p.entitlement?.status === 'ACTIVE'
            ? p.entitlement.endsAt.toISOString()
            : null,
        canRetry:
          p.status === 'REJECTED' &&
          p.plan.status === 'ACTIVE' &&
          p.plan.isPurchasable &&
          !p.plan.isFree,
      })),
      nextCursor:
        rows.length > PAYMENT_HISTORY_PAGE_SIZE && last
          ? encodePersonalCursor({ t: last.submittedAt.toISOString(), id: last.id })
          : null,
    }),
  };
}
