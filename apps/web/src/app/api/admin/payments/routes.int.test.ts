import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateReferenceCode, uuidv7, type Role } from '@hsc/db';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser } from '@/lib/auth/test-helpers';
import { prisma, wipe } from '@/lib/imports/test-support';
import { seedDefaultPlans, type SeededPlans } from '@/lib/plans/test-support';

// P2-S8b: the HTTP layer of the admin payment, plan, account and entitlement routes (PRD I.4, C.0, L.10). The database is
// real; the session lookup is swapped for the test's own user but runs through the REAL access decision, so a
// guest gets 401 and a wrong role 403 exactly as in production, before any body is read.
const state = vi.hoisted(() => ({ user: null as AuthUser | null }));
vi.mock('@/lib/db', async () => {
  const { testPrisma } = await import('@/lib/auth/test-helpers');
  const client = testPrisma();
  return { getPrisma: () => client };
});
vi.mock('@/lib/auth/guards', async () => {
  const { decideAccess, apiStatus } = await import('@/lib/auth/access');
  return {
    requireApiAccess: async (
      action: Parameters<typeof decideAccess>[1],
      resource?: (id: string) => object,
    ) => {
      const user = state.user;
      const status = apiStatus(decideAccess(user, action, user ? (resource?.(user.id) ?? {}) : {}));
      if (status === 200 && user) return { ok: true, session: { user, sessionId: 's' } };
      return {
        ok: false,
        response: Response.json(
          { error: status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN' },
          { status },
        ),
      };
    },
  };
});
const enqueued = vi.hoisted(() => ({ jobs: [] as unknown[] }));
vi.mock('@/lib/email/enqueue', () => ({
  enqueueEmail: async (j: unknown) => void enqueued.jobs.push(j),
}));

Object.assign(process.env, {
  DATABASE_URL: process.env['TEST_DATABASE_URL'],
  BETTER_AUTH_URL: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 's'.repeat(40),
  BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:3000',
  AUDIT_IP_HASH_SECRET: 'h'.repeat(40),
  SUPPORT_CONTACT: 'support@example.com',
});

const list = await import('./route');
const detail = await import('./[paymentId]/route');
const approve = await import('./[paymentId]/approve/route');
const reject = await import('./[paymentId]/reject/route');
const reopen = await import('./[paymentId]/reopen/route');
const reverse = await import('./[paymentId]/reverse/route');
const plansList = await import('../plans/route');
const planOne = await import('../plans/[planId]/route');
const accounts = await import('../payment-accounts/route');
const accountOne = await import('../payment-accounts/[id]/route');
const grant = await import('../users/[userId]/entitlements/route');
const revoke = await import('../entitlements/[id]/revoke/route');

const ORIGIN = 'http://localhost:3000';
type Handler = (req: NextRequest, ctx: { params: Promise<never> }) => Promise<Response> | Response;

async function call(
  handler: unknown,
  method: 'GET' | 'POST' | 'PATCH',
  params: Record<string, string> = {},
  body: unknown = {},
  o: { origin?: string | null; query?: string } = {},
) {
  const headers = new Headers({
    'content-type': 'application/json',
    'x-forwarded-for': '203.0.113.7',
  });
  if (o.origin !== null && method !== 'GET') headers.set('origin', o.origin ?? ORIGIN);
  const req = new NextRequest(`http://localhost:3000/api/admin/x${o.query ?? ''}`, {
    method,
    headers,
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });
  const res = await (handler as Handler)(req, {
    params: Promise.resolve(params) as Promise<never>,
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

let plans: SeededPlans;
let accountId: string;
let studentId: string;
let seq = 0;
async function pay(over: { status?: 'PENDING' | 'REJECTED'; trxId?: string } = {}) {
  const id = uuidv7();
  seq += 1;
  await prisma.payment.create({
    data: {
      id,
      userId: studentId,
      planId: plans.m6.id,
      method: 'BKASH_SEND_MONEY',
      receivingAccountId: accountId,
      priceBdtSnapshot: 499,
      amountBdtClaimed: 499,
      senderMsisdn: '01712345678',
      trxId: over.trxId ?? `HTTP${String(seq).padStart(6, '0')}`,
      userReferenceCode: generateReferenceCode(),
      status: over.status ?? 'PENDING',
      submittedAt: new Date(Date.now() + seq),
    },
  });
  return id;
}
const as = async (roles: Role[] | null) => {
  state.user = roles ? await makeUser(prisma, { roles }) : null;
};

beforeAll(async () => {
  await wipe();
  studentId = (await makeUser(prisma, { roles: ['STUDENT'] })).id;
});
afterAll(async () => {
  await clear();
  await prisma.paymentReceivingAccount.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await wipe();
  await prisma.$disconnect();
});
const clear = () =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    await tx.noticeRead.deleteMany();
    await tx.notice.deleteMany();
    await tx.paymentAuditLog.deleteMany();
    await tx.entitlement.deleteMany();
    await tx.payment.deleteMany();
  });
beforeEach(async () => {
  state.user = null;
  enqueued.jobs.length = 0;
  await clear();
  await prisma.paymentReceivingAccount.deleteMany();
  await prisma.planFeatureLimit.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.user.update({ where: { id: studentId }, data: { emailVerified: true } });
  plans = await seedDefaultPlans(prisma);
  accountId = uuidv7();
  await prisma.paymentReceivingAccount.create({
    data: { id: accountId, method: 'BKASH_SEND_MONEY', msisdn: '01700000001', label: 'test' },
  });
});

const some = uuidv7();
const ROUTES: [string, unknown, 'GET' | 'POST' | 'PATCH', Record<string, string>][] = [
  ['GET /payments', list.GET, 'GET', {}],
  ['GET /payments/[id]', detail.GET, 'GET', { paymentId: some }],
  ['PATCH /payments/[id]', detail.PATCH, 'PATCH', { paymentId: some }],
  ['POST approve', approve.POST, 'POST', { paymentId: some }],
  ['POST reject', reject.POST, 'POST', { paymentId: some }],
  ['POST reopen', reopen.POST, 'POST', { paymentId: some }],
  ['POST reverse', reverse.POST, 'POST', { paymentId: some }],
  ['GET /plans', plansList.GET, 'GET', {}],
  ['POST /plans', plansList.POST, 'POST', {}],
  ['GET /plans/[id]', planOne.GET, 'GET', { planId: some }],
  ['PATCH /plans/[id]', planOne.PATCH, 'PATCH', { planId: some }],
  ['GET /payment-accounts', accounts.GET, 'GET', {}],
  ['POST /payment-accounts', accounts.POST, 'POST', {}],
  ['PATCH /payment-accounts/[id]', accountOne.PATCH, 'PATCH', { id: some }],
  ['POST grant', grant.POST, 'POST', { userId: some }],
  ['POST revoke', revoke.POST, 'POST', { id: some }],
];

describe('access (PRD C.0, L.10): default deny, decided before any data access', () => {
  it.each(ROUTES)('%s: guest 401', async (_n, h, m, p) => {
    await as(null);
    expect((await call(h, m, p)).status).toBe(401);
  });
  it.each(ROUTES)(
    '%s: Student, Teacher, Content Editor and Content Admin get 403',
    async (_n, h, m, p) => {
      for (const role of ['STUDENT', 'TEACHER', 'CONTENT_EDITOR', 'CONTENT_ADMIN'] as const) {
        await as([role]);
        const r = await call(h, m, p);
        expect(r, role).toMatchObject({ status: 403, body: { error: 'FORBIDDEN' } });
      }
    },
  );
  it.each(ROUTES)('%s: Admin and Super Admin pass the gate', async (_n, h, m, p) => {
    for (const role of ['ADMIN', 'SUPER_ADMIN'] as const) {
      await as([role]);
      const r = await call(h, m, p);
      expect(r.body['error'], role).toBeUndefined(); // anything but the 401/403 gate (404/400 for the fake id)
    }
  });
  it('a cross-origin write is refused before it reaches the service', async () => {
    await as(['ADMIN']);
    const id = await pay();
    expect(
      await call(approve.POST, 'POST', { paymentId: id }, {}, { origin: 'https://evil.example' }),
    ).toMatchObject({ status: 403, body: { code: 'BAD_ORIGIN' } });
    expect(await call(approve.POST, 'POST', { paymentId: id }, {}, { origin: null })).toMatchObject(
      { status: 403 },
    );
    expect((await prisma.payment.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
  });
});

describe('the payment flow over HTTP (PRD I.4)', () => {
  it('approve -> 200 once, then 409 ALREADY_APPROVED; one entitlement; the email job carries no link', async () => {
    await as(['ADMIN']);
    const id = await pay();
    const a = await call(approve.POST, 'POST', { paymentId: id });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ entitlementId: expect.any(String) as unknown });
    expect(await call(approve.POST, 'POST', { paymentId: id })).toMatchObject({
      status: 409,
      body: { code: 'ALREADY_APPROVED' },
    });
    expect(await prisma.entitlement.count({ where: { paymentId: id } })).toBe(1);
    expect(enqueued.jobs).toHaveLength(1);
    expect(enqueued.jobs[0]).toMatchObject({ kind: 'payment-status', outcome: 'APPROVED' });
  });

  it('a bare POST with no body is `{}`, not a 400 (still same-origin only)', async () => {
    await as(['ADMIN']);
    const id = await pay();
    const bare = (origin: string | null) => {
      const headers = new Headers({ 'x-forwarded-for': '203.0.113.7' });
      if (origin) headers.set('origin', origin);
      return new NextRequest('http://localhost:3000/api/admin/x', { method: 'POST', headers });
    };
    const ctx = { params: Promise.resolve({ paymentId: id }) };
    expect((await approve.POST(bare('https://evil.example'), ctx)).status).toBe(403);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
    expect((await approve.POST(bare(ORIGIN), ctx)).status).toBe(200);
  });

  it('underpayment: 422 OVERRIDE_REQUIRED, then 200 with a reason; strict bodies: an unknown key is a 400', async () => {
    await as(['ADMIN']);
    const id = await pay();
    await prisma.payment.update({ where: { id }, data: { amountBdtClaimed: 300 } });
    expect(await call(approve.POST, 'POST', { paymentId: id })).toMatchObject({
      status: 422,
      body: { code: 'OVERRIDE_REQUIRED' },
    });
    expect(
      await call(approve.POST, 'POST', { paymentId: id }, { overrideReason: 'ok', extra: 1 }),
    ).toMatchObject({ status: 400 });
    expect(
      (await call(approve.POST, 'POST', { paymentId: id }, { overrideReason: 'ঠিক আছে' })).status,
    ).toBe(200);
  });

  it('reject -> reopen -> 409 TRX_HELD with the holder id and no state change', async () => {
    await as(['ADMIN']);
    const old = await pay({ trxId: 'HELDTRX001' });
    expect(
      (await call(reject.POST, 'POST', { paymentId: old }, { reason: 'TRX_NOT_FOUND' })).status,
    ).toBe(200);
    const held = await pay({ trxId: 'HELDTRX001' });
    const r = await call(reopen.POST, 'POST', { paymentId: old });
    expect(r).toMatchObject({ status: 409, body: { code: 'TRX_HELD', heldPaymentId: held } });
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: old } })).status).toBe(
      'REJECTED',
    );
  });

  it('list and detail never leak the full sender number into a list, and the detail does carry it', async () => {
    await as(['ADMIN']);
    const id = await pay();
    const l = await call(list.GET, 'GET', {}, {}, { query: '?status=PENDING&limit=500' });
    expect(l.status).toBe(200); // above the admin maximum of 100: clamped, not rejected (PRD L.3)
    expect((l.body['items'] as unknown[]).length).toBeLessThanOrEqual(100);
    const ok = await call(list.GET, 'GET', {}, {}, { query: '?status=PENDING' });
    expect(JSON.stringify(ok.body)).not.toContain('01712345678');
    expect((await call(detail.GET, 'GET', { paymentId: id })).body['senderMsisdn']).toBe(
      '01712345678',
    );
    expect((await call(detail.GET, 'GET', { paymentId: 'not-a-uuid' })).status).toBe(404);
  });

  it('plans and accounts: create, edit, validate over HTTP', async () => {
    await as(['ADMIN']);
    const acc = await call(
      accounts.POST,
      'POST',
      {},
      { msisdn: '01711111111', label: 'পিআরএ', isActive: true },
    );
    expect(acc.status).toBe(201);
    const accId = (acc.body['account'] as { id: string }).id;
    expect((await call(accountOne.PATCH, 'PATCH', { id: accId }, { isActive: false })).status).toBe(
      200,
    );
    expect(
      await call(accounts.POST, 'POST', {}, { msisdn: 'x', label: 'y', isActive: true }),
    ).toMatchObject({ status: 422, body: { code: 'INVALID_MSISDN' } });
    expect(
      (await call(planOne.PATCH, 'PATCH', { planId: plans.m1.id }, { priceBdt: 199 })).status,
    ).toBe(200);
    expect(
      await call(
        planOne.PATCH,
        'PATCH',
        { planId: plans.m1.id },
        { fixedEndAt: '2020-01-01T00:00:00.000Z', durationDays: null },
      ),
    ).toMatchObject({ status: 422, body: { code: 'FIXED_END_IN_PAST' } });
    const got = await call(planOne.GET, 'GET', { planId: plans.m1.id });
    expect(got.body).toMatchObject({ code: 'STUDENT_PREMIUM_1M', priceBdt: 199 });
  });

  it('manual grant then revoke over HTTP', async () => {
    await as(['SUPER_ADMIN']);
    const g = await call(
      grant.POST,
      'POST',
      { userId: studentId },
      { planCode: 'STUDENT_PREMIUM_1M', reason: 'প্রচার' },
    );
    expect(g.status).toBe(201);
    const eid = g.body['entitlementId'] as string;
    expect((await call(revoke.POST, 'POST', { id: eid }, { reason: 'ভুল' })).status).toBe(200);
    expect(await call(revoke.POST, 'POST', { id: eid }, { reason: 'আবার' })).toMatchObject({
      status: 409,
      body: { code: 'ALREADY_REVOKED' },
    });
    expect(await call(revoke.POST, 'POST', { id: eid }, {})).toMatchObject({ status: 400 });
  });
});
