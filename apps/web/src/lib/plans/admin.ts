import { Prisma, highestRole, uuidv7, writeAudit, type PrismaClient } from '@hsc/db';
import {
  accountInput,
  accountListSchema,
  accountPatchInput,
  accountRowSchema,
  createPlanInput,
  grantEntitlementInput,
  planDetailSchema,
  planListSchema,
  revokeEntitlementInput,
  updatePlanInput,
  type AccountListDTO,
  type AccountRowDTO,
  type PlanDetailDTO,
  type PlanListDTO,
} from '@/dto/admin/payments';
import { authorize } from '../auth/authorize';
import type { ActorContext } from '../auth/actions';
import { invalidateUserCache } from '../auth/user-context';
import { normalizeMsisdn } from '../payments/normalize';
import { lockUser } from './limits';
import { computeEntitlementWindow } from './stacking';

// Admin side of plans, receiving accounts and entitlements (PRD I.1, I.6, J.9; ADM-17/18/19, OV-33, OV-41).
//  - Plans and receiving accounts: `plan.manage` (Admin, Super Admin). Entitlements: `payment.review` (same roles).
//  - These tables are not payments, so `PaymentAuditLog` (payment id NOT NULL) is the wrong trail: every change writes
//    an `AuditLog` row in the same transaction with before/after.
//  - Price changes apply to new submissions only (I.1): `Payment.priceBdtSnapshot` is never touched here.

export type AdminFail =
  | { ok: false; status: 403; code: 'FORBIDDEN' }
  | { ok: false; status: 404; code: 'NOT_FOUND' }
  | { ok: false; status: 400; code: 'BAD_REQUEST' }
  | {
      ok: false;
      status: 422;
      code:
        | 'INVALID_FIELDS'
        | 'FIXED_END_IN_PAST'
        | 'TERM_REQUIRED'
        | 'FREE_PLAN_RULES'
        | 'INVALID_MSISDN'
        | 'INVALID_WINDOW'
        | 'INVALID_PLAN'
        | 'INVALID_PROMO';
    }
  | { ok: false; status: 409; code: 'CODE_TAKEN' | 'ALREADY_REVOKED' | 'FIXED_END_PASSED' };
const fail = <T extends AdminFail>(f: T): T => f;
const FORBIDDEN = { ok: false, status: 403, code: 'FORBIDDEN' } as const;
const BAD = { ok: false, status: 400, code: 'BAD_REQUEST' } as const;

const who = (a: ActorContext) => ({
  actorId: a.user.id,
  actorRole: highestRole(a.user.roles),
  ipHash: a.ipHash,
});

// ───────── plans ─────────

const planSelect = {
  id: true,
  code: true,
  audience: true,
  nameBn: true,
  nameEn: true,
  priceBdt: true,
  durationDays: true,
  fixedEndAt: true,
  rank: true,
  isFree: true,
  isPurchasable: true,
  status: true,
  sortOrder: true,
  compareAtPriceBdt: true,
  promoBadgeBn: true,
  promoBadgeEn: true,
  firstTimeOnly: true,
} as const satisfies Prisma.PlanSelect;
type PlanRow = Prisma.PlanGetPayload<{ select: typeof planSelect }>;
const planDto = (p: PlanRow) => ({ ...p, fixedEndAt: p.fixedEndAt?.toISOString() ?? null });

export async function listPlans(
  prisma: PrismaClient,
  actor: ActorContext,
): Promise<{ ok: true; body: PlanListDTO } | typeof FORBIDDEN> {
  if (!authorize(actor.user, 'plan.manage').ok) return FORBIDDEN;
  const rows = await prisma.plan.findMany({
    orderBy: [{ audience: 'asc' }, { sortOrder: 'asc' }, { code: 'asc' }],
    take: 100,
    select: planSelect,
  });
  return { ok: true, body: planListSchema.parse({ items: rows.map(planDto) }) };
}

export async function getPlan(
  prisma: PrismaClient,
  actor: ActorContext,
  planId: string,
): Promise<{ ok: true; body: PlanDetailDTO } | typeof FORBIDDEN | AdminFail> {
  if (!authorize(actor.user, 'plan.manage').ok) return FORBIDDEN;
  const p = await prisma.plan.findUnique({
    where: { id: planId },
    select: {
      ...planSelect,
      limits: {
        orderBy: { featureKey: 'asc' },
        select: { featureKey: true, limitValue: true, period: true, enabled: true },
      },
    },
  });
  if (!p) return { ok: false, status: 404, code: 'NOT_FOUND' };
  return { ok: true, body: planDetailSchema.parse({ ...planDto(p), limits: p.limits }) };
}

/** The term rules of PRD I.1 / D.7, checked before the database CHECK so the admin gets a clear field error. */
function termProblem(
  t: {
    isFree: boolean;
    durationDays: number | null;
    fixedEndAt: Date | null;
  },
  now: Date,
): 'FREE_PLAN_RULES' | 'TERM_REQUIRED' | 'FIXED_END_IN_PAST' | null {
  if (t.isFree) return t.durationDays === null && t.fixedEndAt === null ? null : 'FREE_PLAN_RULES';
  if ((t.durationDays !== null) === (t.fixedEndAt !== null)) return 'TERM_REQUIRED';
  if (t.fixedEndAt && t.fixedEndAt.getTime() <= now.getTime()) return 'FIXED_END_IN_PAST';
  return null;
}

/**
 * The offer rules (P2-S10a), checked on the merged values before the database CHECKs so the admin gets a field error:
 * the crossed-out price must be higher than the price charged, and the free plan is never on offer.
 */
export function promoProblem(p: {
  isFree: boolean;
  priceBdt: number;
  compareAtPriceBdt: number | null;
  promoBadgeBn: string | null;
  promoBadgeEn: string | null;
  firstTimeOnly: boolean;
}): 'INVALID_PROMO' | null {
  const any =
    p.compareAtPriceBdt !== null ||
    p.promoBadgeBn !== null ||
    p.promoBadgeEn !== null ||
    p.firstTimeOnly;
  if (p.isFree) return any ? 'INVALID_PROMO' : null;
  if (p.compareAtPriceBdt !== null && p.compareAtPriceBdt <= p.priceBdt) return 'INVALID_PROMO';
  return null;
}

export async function createPlan(
  prisma: PrismaClient,
  actor: ActorContext,
  raw: unknown,
  now: Date = new Date(),
): Promise<{ ok: true; planId: string } | AdminFail> {
  if (!authorize(actor.user, 'plan.manage').ok) return FORBIDDEN;
  const input = createPlanInput.safeParse(raw);
  if (!input.success) return BAD;
  const i = input.data;
  const fixedEndAt = i.fixedEndAt ? new Date(i.fixedEndAt) : null;
  // A plan made here is always a paid plan: the single Free plan per audience comes from the seed (PRD D.7).
  const problem = termProblem({ isFree: false, durationDays: i.durationDays, fixedEndAt }, now);
  if (problem) return fail({ ok: false, status: 422, code: problem });
  if (promoProblem({ isFree: false, ...i }))
    return { ok: false, status: 422, code: 'INVALID_PROMO' };
  const id = uuidv7();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.plan.create({
        data: {
          id,
          code: i.code,
          audience: i.audience,
          nameBn: i.nameBn,
          nameEn: i.nameEn,
          priceBdt: i.priceBdt,
          durationDays: i.durationDays,
          fixedEndAt,
          rank: i.rank,
          isFree: false,
          isPurchasable: i.isPurchasable,
          status: i.status,
          sortOrder: i.sortOrder,
          compareAtPriceBdt: i.compareAtPriceBdt,
          promoBadgeBn: i.promoBadgeBn,
          promoBadgeEn: i.promoBadgeEn,
          firstTimeOnly: i.firstTimeOnly,
          limits: { create: i.limits },
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        ...who(actor),
        action: 'plan.create',
        entityType: 'Plan',
        entityId: id,
        after: { code: i.code, priceBdt: i.priceBdt, rank: i.rank, status: i.status },
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return { ok: false, status: 409, code: 'CODE_TAKEN' };
    throw e;
  }
  return { ok: true, planId: id };
}

export async function updatePlan(
  prisma: PrismaClient,
  actor: ActorContext,
  planId: string,
  raw: unknown,
  now: Date = new Date(),
): Promise<{ ok: true } | AdminFail> {
  if (!authorize(actor.user, 'plan.manage').ok) return FORBIDDEN;
  const input = updatePlanInput.safeParse(raw);
  if (!input.success) return BAD;
  const i = input.data;
  return prisma.$transaction(async (tx): Promise<{ ok: true } | AdminFail> => {
    await tx.$queryRaw`SELECT "id" FROM "Plan" WHERE "id" = ${planId}::uuid FOR UPDATE`;
    const cur = await tx.plan.findUnique({
      where: { id: planId },
      select: {
        ...planSelect,
        limits: { select: { featureKey: true, limitValue: true, period: true, enabled: true } },
      },
    });
    if (!cur) return { ok: false, status: 404, code: 'NOT_FOUND' };

    const next = {
      isFree: cur.isFree,
      durationDays: i.durationDays !== undefined ? i.durationDays : cur.durationDays,
      fixedEndAt:
        i.fixedEndAt !== undefined
          ? i.fixedEndAt
            ? new Date(i.fixedEndAt)
            : null
          : cur.fixedEndAt,
    };
    // Only re-check the term when the admin touched it: an existing plan whose fixed end has passed must stay editable
    // (retire it, change its name) without being forced to move the date.
    const termTouched = i.durationDays !== undefined || i.fixedEndAt !== undefined;
    if (termTouched) {
      const problem = termProblem(next, now);
      if (problem) return fail({ ok: false, status: 422, code: problem });
    }
    // The Free plan stays free, active and unpurchasable: students fall back to it (PRD I.2, D.7).
    if (cur.isFree) {
      if (
        (i.priceBdt !== undefined && i.priceBdt !== 0) ||
        i.isPurchasable === true ||
        (i.status !== undefined && i.status !== 'ACTIVE')
      )
        return { ok: false, status: 422, code: 'FREE_PLAN_RULES' };
    }
    // The offer is judged on the values AFTER this change: lowering the price below a stored "was" price is fine, raising it
    // to or past it is not.
    const merged = {
      isFree: cur.isFree,
      priceBdt: i.priceBdt ?? cur.priceBdt,
      compareAtPriceBdt:
        i.compareAtPriceBdt !== undefined ? i.compareAtPriceBdt : cur.compareAtPriceBdt,
      promoBadgeBn: i.promoBadgeBn !== undefined ? i.promoBadgeBn : cur.promoBadgeBn,
      promoBadgeEn: i.promoBadgeEn !== undefined ? i.promoBadgeEn : cur.promoBadgeEn,
      firstTimeOnly: i.firstTimeOnly ?? cur.firstTimeOnly,
    };
    if (promoProblem(merged)) return { ok: false, status: 422, code: 'INVALID_PROMO' };

    const data: Prisma.PlanUpdateInput = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const set = <K extends keyof PlanRow>(
      k: K,
      v: PlanRow[K] | undefined,
      cmp?: (a: PlanRow[K], b: PlanRow[K]) => boolean,
    ) => {
      if (v === undefined) return;
      const same = cmp ? cmp(cur[k], v) : cur[k] === v;
      if (same) return;
      (data as Record<string, unknown>)[k] = v;
      before[k] = cur[k] instanceof Date ? (cur[k] as Date).toISOString() : cur[k];
      after[k] = v instanceof Date ? v.toISOString() : v;
    };
    set('nameBn', i.nameBn);
    set('nameEn', i.nameEn);
    set('priceBdt', i.priceBdt);
    set('rank', i.rank);
    set('isPurchasable', i.isPurchasable);
    set('status', i.status);
    set('sortOrder', i.sortOrder);
    set('compareAtPriceBdt', i.compareAtPriceBdt);
    set('promoBadgeBn', i.promoBadgeBn);
    set('promoBadgeEn', i.promoBadgeEn);
    set('firstTimeOnly', i.firstTimeOnly);
    set('durationDays', i.durationDays);
    set(
      'fixedEndAt',
      i.fixedEndAt === undefined ? undefined : i.fixedEndAt ? new Date(i.fixedEndAt) : null,
      (a, b) => (a?.getTime() ?? null) === (b?.getTime() ?? null),
    );

    const limitChanges: { featureKey: string; from: unknown; to: unknown }[] = [];
    if (i.limits) {
      for (const l of i.limits) {
        const old = cur.limits.find((x) => x.featureKey === l.featureKey);
        if (
          old &&
          old.limitValue === l.limitValue &&
          old.period === l.period &&
          old.enabled === l.enabled
        )
          continue;
        limitChanges.push({ featureKey: l.featureKey, from: old ?? null, to: l });
        await tx.planFeatureLimit.upsert({
          where: { planId_featureKey: { planId, featureKey: l.featureKey } },
          create: { planId, ...l },
          update: { limitValue: l.limitValue, period: l.period, enabled: l.enabled },
          select: { planId: true },
        });
      }
    }
    if (Object.keys(data).length === 0 && limitChanges.length === 0) return { ok: true };
    if (Object.keys(data).length > 0)
      await tx.plan.update({ where: { id: planId }, data, select: { id: true } });
    await writeAudit(tx, {
      ...who(actor),
      action: 'plan.update',
      entityType: 'Plan',
      entityId: planId,
      before: {
        ...before,
        ...(limitChanges.length
          ? {
              limits: limitChanges.map((c) => ({
                featureKey: c.featureKey,
                ...(c.from as object | null),
              })),
            }
          : {}),
      },
      after: {
        ...after,
        ...(limitChanges.length ? { limits: limitChanges.map((c) => c.to) } : {}),
      },
    });
    return { ok: true };
  });
}

// ───────── receiving accounts ─────────

const accountSelect = {
  id: true,
  method: true,
  msisdn: true,
  label: true,
  isActive: true,
  createdAt: true,
} as const satisfies Prisma.PaymentReceivingAccountSelect;
const accountDto = (
  a: Prisma.PaymentReceivingAccountGetPayload<{ select: typeof accountSelect }>,
): AccountRowDTO => accountRowSchema.parse({ ...a, createdAt: a.createdAt.toISOString() });

export async function listAccounts(
  prisma: PrismaClient,
  actor: ActorContext,
): Promise<{ ok: true; body: AccountListDTO } | typeof FORBIDDEN> {
  if (!authorize(actor.user, 'plan.manage').ok) return FORBIDDEN;
  const rows = await prisma.paymentReceivingAccount.findMany({
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 100,
    select: accountSelect,
  });
  return { ok: true, body: accountListSchema.parse({ items: rows.map(accountDto) }) };
}

export async function createAccount(
  prisma: PrismaClient,
  actor: ActorContext,
  raw: unknown,
): Promise<{ ok: true; account: AccountRowDTO } | AdminFail> {
  if (!authorize(actor.user, 'plan.manage').ok) return FORBIDDEN;
  const input = accountInput.safeParse(raw);
  if (!input.success) return BAD;
  const msisdn = normalizeMsisdn(input.data.msisdn);
  if (!msisdn) return { ok: false, status: 422, code: 'INVALID_MSISDN' };
  const id = uuidv7();
  const row = await prisma.$transaction(async (tx) => {
    const a = await tx.paymentReceivingAccount.create({
      data: {
        id,
        method: 'BKASH_SEND_MONEY',
        msisdn,
        label: input.data.label,
        isActive: input.data.isActive,
      },
      select: accountSelect,
    });
    await writeAudit(tx, {
      ...who(actor),
      action: 'paymentAccount.create',
      entityType: 'PaymentReceivingAccount',
      entityId: id,
      after: { msisdn, label: a.label, isActive: a.isActive },
    });
    return a;
  });
  return { ok: true, account: accountDto(row) };
}

export async function updateAccount(
  prisma: PrismaClient,
  actor: ActorContext,
  id: string,
  raw: unknown,
): Promise<{ ok: true; account: AccountRowDTO } | AdminFail> {
  if (!authorize(actor.user, 'plan.manage').ok) return FORBIDDEN;
  const input = accountPatchInput.safeParse(raw);
  if (!input.success) return BAD;
  let msisdn: string | undefined;
  if (input.data.msisdn !== undefined) {
    const n = normalizeMsisdn(input.data.msisdn);
    if (!n) return { ok: false, status: 422, code: 'INVALID_MSISDN' };
    msisdn = n;
  }
  return prisma.$transaction(
    async (tx): Promise<{ ok: true; account: AccountRowDTO } | AdminFail> => {
      await tx.$queryRaw`SELECT "id" FROM "PaymentReceivingAccount" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const cur = await tx.paymentReceivingAccount.findUnique({
        where: { id },
        select: accountSelect,
      });
      if (!cur) return { ok: false, status: 404, code: 'NOT_FOUND' };
      const data: Prisma.PaymentReceivingAccountUpdateInput = {};
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      if (msisdn !== undefined && msisdn !== cur.msisdn) {
        data.msisdn = msisdn;
        before['msisdn'] = cur.msisdn;
        after['msisdn'] = msisdn;
      }
      if (input.data.label !== undefined && input.data.label !== cur.label) {
        data.label = input.data.label;
        before['label'] = cur.label;
        after['label'] = input.data.label;
      }
      if (input.data.isActive !== undefined && input.data.isActive !== cur.isActive) {
        data.isActive = input.data.isActive;
        before['isActive'] = cur.isActive;
        after['isActive'] = input.data.isActive;
      }
      if (Object.keys(data).length === 0) return { ok: true, account: accountDto(cur) };
      const row = await tx.paymentReceivingAccount.update({
        where: { id },
        data,
        select: accountSelect,
      });
      await writeAudit(tx, {
        ...who(actor),
        action: 'paymentAccount.update',
        entityType: 'PaymentReceivingAccount',
        entityId: id,
        before,
        after,
      });
      return { ok: true, account: accountDto(row) };
    },
  );
}

// ───────── manual entitlements (OV-33) ─────────

/** Admin grant (PRD I.6, `source = ADMIN_GRANT`, reason audit-logged). With no dates, the stacking rule decides. */
export async function grantEntitlement(
  prisma: PrismaClient,
  actor: ActorContext,
  userId: string,
  raw: unknown,
  now: Date = new Date(),
): Promise<{ ok: true; entitlementId: string; startsAt: Date; endsAt: Date } | AdminFail> {
  if (!authorize(actor.user, 'payment.review').ok) return FORBIDDEN;
  const input = grantEntitlementInput.safeParse(raw);
  if (!input.success) return BAD;
  const i = input.data;
  if ((i.startsAt === undefined) !== (i.endsAt === undefined))
    return { ok: false, status: 422, code: 'INVALID_WINDOW' };
  try {
    return await prisma.$transaction(
      async (
        tx,
      ): Promise<{ ok: true; entitlementId: string; startsAt: Date; endsAt: Date } | AdminFail> => {
        const u = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
        if (!u) return { ok: false, status: 404, code: 'NOT_FOUND' };
        await lockUser(tx, userId);
        const plan = await tx.plan.findUnique({
          where: { code: i.planCode },
          select: {
            id: true,
            rank: true,
            durationDays: true,
            fixedEndAt: true,
            isFree: true,
            status: true,
            audience: true,
          },
        });
        // A grant of the free plan is meaningless, and a RETIRED plan is closed; a HIDDEN one may still be gifted.
        if (!plan || plan.isFree || plan.status === 'RETIRED')
          return { ok: false, status: 422, code: 'INVALID_PLAN' };
        let startsAt: Date;
        let endsAt: Date;
        if (i.startsAt !== undefined && i.endsAt !== undefined) {
          startsAt = new Date(i.startsAt);
          endsAt = new Date(i.endsAt);
          if (endsAt.getTime() <= startsAt.getTime())
            return { ok: false, status: 422, code: 'INVALID_WINDOW' };
        } else {
          const active = await tx.entitlement.findMany({
            where: {
              userId,
              status: 'ACTIVE',
              endsAt: { gt: now },
              plan: { audience: plan.audience },
            },
            select: { endsAt: true, plan: { select: { rank: true } } },
            take: 200,
          });
          const w = computeEntitlementWindow(
            now,
            plan,
            active.map((e) => ({ rank: e.plan.rank, endsAt: e.endsAt })),
          );
          if (!w.ok)
            return w.code === 'FIXED_END_PASSED'
              ? { ok: false, status: 409, code: 'FIXED_END_PASSED' }
              : { ok: false, status: 422, code: 'INVALID_PLAN' };
          startsAt = w.startsAt;
          endsAt = w.endsAt;
        }
        const id = uuidv7();
        await tx.entitlement.create({
          data: {
            id,
            userId,
            planId: plan.id,
            source: 'ADMIN_GRANT',
            startsAt,
            endsAt,
            createdById: actor.user.id,
          },
          select: { id: true },
        });
        await writeAudit(tx, {
          ...who(actor),
          action: 'entitlement.grant',
          entityType: 'Entitlement',
          entityId: id,
          after: {
            userId,
            planCode: i.planCode,
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            reason: i.reason,
          },
        });
        return { ok: true, entitlementId: id, startsAt, endsAt };
      },
    );
  } finally {
    invalidateUserCache(userId);
  }
}

export async function revokeEntitlement(
  prisma: PrismaClient,
  actor: ActorContext,
  entitlementId: string,
  raw: unknown,
): Promise<{ ok: true; userId: string } | AdminFail> {
  if (!authorize(actor.user, 'payment.review').ok) return FORBIDDEN;
  const input = revokeEntitlementInput.safeParse(raw);
  if (!input.success) return BAD;
  const holder: { userId: string | null } = { userId: null }; // set inside the transaction callback
  try {
    const out = await prisma.$transaction(
      async (tx): Promise<{ ok: true; userId: string } | AdminFail> => {
        const rows = await tx.$queryRaw<{ userId: string; status: string }[]>`
        SELECT "userId", "status"::text AS "status" FROM "Entitlement" WHERE "id" = ${entitlementId}::uuid FOR UPDATE`;
        const e = rows[0];
        if (!e) return { ok: false, status: 404, code: 'NOT_FOUND' };
        holder.userId = e.userId;
        if (e.status === 'REVOKED') return { ok: false, status: 409, code: 'ALREADY_REVOKED' };
        await lockUser(tx, e.userId);
        await tx.entitlement.update({
          where: { id: entitlementId },
          data: { status: 'REVOKED', revokedReason: input.data.reason },
          select: { id: true },
        });
        await writeAudit(tx, {
          ...who(actor),
          action: 'entitlement.revoke',
          entityType: 'Entitlement',
          entityId: entitlementId,
          before: { status: 'ACTIVE', userId: e.userId },
          after: { status: 'REVOKED', reason: input.data.reason },
        });
        return { ok: true, userId: e.userId };
      },
    );
    return out;
  } finally {
    if (holder.userId) invalidateUserCache(holder.userId);
  }
}
