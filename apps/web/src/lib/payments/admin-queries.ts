import type { Prisma, PrismaClient } from '@hsc/db';
import {
  ADMIN_PAYMENTS_MAX_PAGE_SIZE,
  ADMIN_PAYMENTS_PAGE_SIZE,
  paymentDetailSchema,
  paymentListSchema,
  type PaymentDetailDTO,
  type PaymentListDTO,
  type PaymentListQuery,
} from '@/dto/admin/payments';
import { authorize, type AuthUser } from '../auth/authorize';
import { decodePersonalCursor, encodePersonalCursor } from '../personal/rows';
import { toLatinDigits } from './normalize';

// ADM-15 / ADM-16 reads (PRD I.4, J.9, I.10). Explicit `select`s, keyset pagination on (submittedAt, id), and one rule
// the whole file serves: the sender number is MASKED in a list and shown in full only on the detail page.

type Fail = {
  status: 401 | 403 | 404 | 400;
  code: 'LOGIN_REQUIRED' | 'FORBIDDEN' | 'NOT_FOUND' | 'BAD_CURSOR';
};

function denied(user: AuthUser | null): Fail | null {
  const d = authorize(user, 'payment.review');
  if (d.ok && user) return null;
  return d.ok || d.reason === 'unauthenticated'
    ? { status: 401, code: 'LOGIN_REQUIRED' }
    : { status: 403, code: 'FORBIDDEN' };
}

/** `01712345678` -> `017••••5678` (PRD I.10 shows `017••••3421`: three digits, four dots, last four). */
export function maskMsisdn(m: string): string {
  return m.length < 8 ? '••••' : `${m.slice(0, 3)}••••${m.slice(-4)}`;
}

/** Dhaka calendar day -> instant (UTC+6, no DST). */
const dhakaStart = (d: string) => new Date(`${d}T00:00:00+06:00`);
const dhakaEnd = (d: string) => new Date(new Date(`${d}T00:00:00+06:00`).getTime() + 86_400_000);

/** What the search box may mean: a transaction id, a sender number, a reference code, or part of an email. */
export function searchWhere(q: string): Prisma.PaymentWhereInput {
  const upper = q.trim().toUpperCase();
  const digits = toLatinDigits(q.trim()).replace(/[\s\-+]/g, '');
  const or: Prisma.PaymentWhereInput[] = [
    { trxId: { startsWith: upper } },
    { userReferenceCode: upper },
    { user: { email: { contains: q.trim(), mode: 'insensitive' } } },
  ];
  if (/^[0-9]{6,13}$/.test(digits)) or.push({ senderMsisdn: { endsWith: digits.slice(-11) } });
  return { OR: or };
}

export type ListOutcome = { status: 200; body: PaymentListDTO } | Fail;

export async function listPayments(
  prisma: PrismaClient,
  user: AuthUser | null,
  query: PaymentListQuery,
): Promise<ListOutcome> {
  const f = denied(user);
  if (f) return f;
  const cursor = query.cursor === undefined ? null : decodePersonalCursor(query.cursor);
  if (query.cursor !== undefined && !cursor) return { status: 400, code: 'BAD_CURSOR' };
  const limit = Math.min(query.limit ?? ADMIN_PAYMENTS_PAGE_SIZE, ADMIN_PAYMENTS_MAX_PAGE_SIZE);
  // The queue (PENDING) is worked oldest first (PRD I.4); every other view is a history, newest first.
  const asc = query.status === 'PENDING';
  const op = asc ? 'gt' : 'lt';

  const and: Prisma.PaymentWhereInput[] = [];
  if (query.status) and.push({ status: query.status });
  if (query.q) and.push(searchWhere(query.q));
  if (query.from) and.push({ submittedAt: { gte: dhakaStart(query.from) } });
  if (query.to) and.push({ submittedAt: { lt: dhakaEnd(query.to) } });
  if (cursor)
    and.push({
      OR: [
        { submittedAt: { [op]: new Date(cursor.t) } },
        { submittedAt: new Date(cursor.t), id: { [op]: cursor.id } },
      ],
    });

  const rows = await prisma.payment.findMany({
    where: and.length ? { AND: and } : {},
    orderBy: [{ submittedAt: asc ? 'asc' : 'desc' }, { id: asc ? 'asc' : 'desc' }],
    take: limit + 1,
    select: {
      id: true,
      status: true,
      trxId: true,
      senderMsisdn: true,
      userReferenceCode: true,
      amountBdtClaimed: true,
      priceBdtSnapshot: true,
      submittedAt: true,
      plan: { select: { code: true, nameBn: true } },
      user: { select: { email: true } },
    },
  });
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];

  // "আগে বাতিল": the same transaction id was rejected on an EARLIER payment (PRD I.3 step 4).
  const earlier = page.length
    ? await prisma.payment.findMany({
        where: { status: 'REJECTED', trxId: { in: page.map((p) => p.trxId) } },
        select: { id: true, trxId: true },
        take: 500,
      })
    : [];

  return {
    status: 200,
    body: paymentListSchema.parse({
      items: page.map((p) => ({
        id: p.id,
        status: p.status,
        planCode: p.plan.code,
        planNameBn: p.plan.nameBn,
        expectedBdt: p.priceBdtSnapshot,
        claimedBdt: p.amountBdtClaimed,
        differenceBdt: p.amountBdtClaimed - p.priceBdtSnapshot,
        senderMasked: maskMsisdn(p.senderMsisdn),
        trxId: p.trxId,
        referenceCode: p.userReferenceCode,
        userEmail: p.user.email,
        submittedAt: p.submittedAt.toISOString(),
        previouslyRejected: earlier.some((e) => e.trxId === p.trxId && e.id !== p.id),
      })),
      nextCursor:
        rows.length > limit && last
          ? encodePersonalCursor({ t: last.submittedAt.toISOString(), id: last.id })
          : null,
    }),
  };
}

export type DetailOutcome = { status: 200; body: PaymentDetailDTO } | Fail;

const SIMPLE = new Set(['string', 'number', 'boolean']);
/** before/after JSON -> a flat "field: from -> to" list. Only primitive values are shown. */
function changesOf(
  before: unknown,
  after: unknown,
): { field: string; from: string | null; to: string | null }[] {
  const b = before && typeof before === 'object' ? (before as Record<string, unknown>) : {};
  const a = after && typeof after === 'object' ? (after as Record<string, unknown>) : {};
  const out: { field: string; from: string | null; to: string | null }[] = [];
  for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) {
    const from = b[k];
    const to = a[k];
    const show = (v: unknown) => (SIMPLE.has(typeof v) ? String(v) : null);
    if (show(from) === show(to)) continue;
    out.push({ field: k, from: show(from), to: show(to) });
  }
  return out.slice(0, 20);
}

export async function getPaymentDetail(
  prisma: PrismaClient,
  user: AuthUser | null,
  paymentId: string,
): Promise<DetailOutcome> {
  const f = denied(user);
  if (f) return f;
  const p = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      status: true,
      method: true,
      userId: true,
      trxId: true,
      senderMsisdn: true,
      userReferenceCode: true,
      amountBdtClaimed: true,
      priceBdtSnapshot: true,
      submittedAt: true,
      rejectionReason: true,
      rejectionNote: true,
      approvalOverrideNote: true,
      reviewedAt: true,
      reviewedBy: { select: { displayName: true } },
      plan: { select: { id: true, code: true, nameBn: true, priceBdt: true } },
      user: { select: { id: true, displayName: true, email: true, emailVerified: true } },
      receivingAccount: { select: { msisdn: true, label: true } },
      entitlement: { select: { id: true, status: true, startsAt: true, endsAt: true } },
      audit: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 200,
        select: {
          id: true,
          action: true,
          before: true,
          after: true,
          note: true,
          createdAt: true,
          actor: { select: { displayName: true } },
        },
      },
    },
  });
  if (!p) return { status: 404, code: 'NOT_FOUND' };
  const [past, rejections, plans] = await Promise.all([
    prisma.payment.findMany({
      where: { userId: p.userId, id: { not: p.id } },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      take: 10,
      select: {
        id: true,
        amountBdtClaimed: true,
        status: true,
        submittedAt: true,
        plan: { select: { nameBn: true } },
      },
    }),
    prisma.payment.findMany({
      where: { trxId: p.trxId, status: 'REJECTED', id: { not: p.id } },
      orderBy: { submittedAt: 'desc' },
      take: 5,
      select: { id: true, rejectionReason: true },
    }),
    prisma.plan.findMany({
      where: { audience: 'STUDENT', status: 'ACTIVE', isPurchasable: true, isFree: false },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
      take: 50,
      select: { code: true, nameBn: true, priceBdt: true },
    }),
  ]);

  return {
    status: 200,
    body: paymentDetailSchema.parse({
      id: p.id,
      status: p.status,
      method: p.method,
      plan: p.plan,
      expectedBdt: p.priceBdtSnapshot,
      claimedBdt: p.amountBdtClaimed,
      senderMsisdn: p.senderMsisdn,
      trxId: p.trxId,
      referenceCode: p.userReferenceCode,
      submittedAt: p.submittedAt.toISOString(),
      rejectionReason: p.rejectionReason,
      rejectionNote: p.rejectionNote,
      approvalOverrideNote: p.approvalOverrideNote,
      reviewedByName: p.reviewedBy?.displayName ?? null,
      reviewedAt: p.reviewedAt?.toISOString() ?? null,
      user: p.user,
      receivingAccount: p.receivingAccount,
      entitlement: p.entitlement
        ? {
            id: p.entitlement.id,
            status: p.entitlement.status,
            startsAt: p.entitlement.startsAt.toISOString(),
            endsAt: p.entitlement.endsAt.toISOString(),
          }
        : null,
      pastPayments: past.map((x) => ({
        id: x.id,
        planNameBn: x.plan.nameBn,
        claimedBdt: x.amountBdtClaimed,
        status: x.status,
        submittedAt: x.submittedAt.toISOString(),
      })),
      earlierRejections: rejections.map((r) => ({ id: r.id, reason: r.rejectionReason })),
      audit: p.audit.map((a) => ({
        id: a.id,
        action: a.action,
        actorName: a.actor?.displayName ?? null,
        note: a.note,
        changes: changesOf(a.before, a.after),
        createdAt: a.createdAt.toISOString(),
      })),
      editablePlans: plans,
    }),
  };
}
