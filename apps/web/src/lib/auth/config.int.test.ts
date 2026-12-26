import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { isUuidV7, uuidv7, type Role } from '@hsc/db';
import { createLogger, type EmailJob } from '@hsc/runtime';
import { createAuth } from './config';
import { makeUser, testPrisma, wipeUsers } from './test-helpers';
import { REFERENCE_CODE_PATTERN } from '@hsc/db';

const prisma = testPrisma();
let jobs: EmailJob[] = [];
let logs: Record<string, unknown>[] = [];

const log = createLogger({
  service: 'test',
  level: 'debug',
  write: (l) => logs.push(JSON.parse(l)),
});
const idTokenFor = (email: string, sub = 'g-1') =>
  `h.${Buffer.from(JSON.stringify({ sub, email, name: 'G User' })).toString('base64url')}.s`;

const auth = createAuth({
  prisma,
  log,
  enqueueEmail: async (j) => void jobs.push(j),
  env: {
    BETTER_AUTH_URL: 'http://localhost:3000',
    BETTER_AUTH_SECRET: 's'.repeat(40),
    BETTER_AUTH_TRUSTED_ORIGINS: ['http://localhost:3000'],
    AUDIT_IP_HASH_SECRET: 'h'.repeat(40),
  },
  googleOverride: {
    clientId: 'x',
    clientSecret: 'y',
    verifyIdToken: async () => true,
    getUserInfo: async (t: { idToken?: string }) => {
      const p = JSON.parse(Buffer.from(t.idToken!.split('.')[1]!, 'base64url').toString());
      return { user: { id: p.sub, email: p.email, name: p.name, emailVerified: true }, data: p };
    },
  },
});

beforeEach(async () => {
  await wipeUsers(prisma);
  jobs = [];
  logs = [];
});
afterAll(async () => {
  await wipeUsers(prisma);
  await prisma.$disconnect();
});

const PW = 'correct horse battery';
const signUp = (email: string, password = PW) =>
  auth.api.signUpEmail({ body: { email, password, name: 'রহিম' } });
const signIn = (email: string, password = PW) =>
  auth.api.signInEmail({ body: { email, password } });
const errCode = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return String((e as { body?: { code?: string } }).body?.code ?? e);
  }
};
const hoursFromNow = (d: Date) => (d.getTime() - Date.now()) / 3_600_000;
const promote = async (userId: string, role: Role) =>
  prisma.userRole.create({ data: { userId, role } });
const tokenFrom = (url: string) => new URL(url).pathname.split('/').pop()!;

describe('sign-up (PRD C.1, D.5)', () => {
  it('creates a UUIDv7 user with displayName, referenceCode, STUDENT role and a 30-day session', async () => {
    const r = await signUp('Rahim@Example.com');
    expect(isUuidV7(r.user.id)).toBe(true);
    const u = await prisma.user.findUniqueOrThrow({
      where: { email: 'rahim@example.com' },
      include: { roles: true },
    });
    expect(u.displayName).toBe('রহিম');
    expect(u.referenceCode).toMatch(REFERENCE_CODE_PATTERN);
    expect(u.status).toBe('ACTIVE');
    expect(u.emailVerified).toBe(false);
    expect(u.roles.map((x) => x.role)).toEqual(['STUDENT']);
    const s = await prisma.session.findFirstOrThrow({ where: { userId: u.id } });
    expect(hoursFromNow(s.expiresAt)).toBeGreaterThan(29 * 24);
    expect(s.ipAddress ?? '').toBe(''); // raw IP never stored
  });

  it('enqueues a verification email whose link lands on /verify-email, valid 24 h', async () => {
    await signUp('v@example.com');
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ kind: 'verify-email', to: 'v@example.com' });
    expect(new URL((jobs[0] as { url: string }).url).searchParams.get('callbackURL')).toBe(
      '/verify-email?status=ok',
    );
    // Email-verification links are stateless signed JWTs (no Verification row): check exp - iat = 24 h.
    const token = new URL((jobs[0] as { url: string }).url).searchParams.get('token')!;
    const claims = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as {
      iat: number;
      exp: number;
    };
    expect(claims.exp - claims.iat).toBe(24 * 3600);
  });

  it('one account per email, case-insensitively; students need 8+ characters', async () => {
    await signUp('dup@example.com');
    expect(await errCode(signUp('DUP@example.com'))).not.toBe('ok');
    expect(await errCode(signUp('short@example.com', '1234567'))).not.toBe('ok');
    expect(await errCode(signUp('eight@example.com', '12345678'))).toBe('ok');
  });
});

describe('sessions by role (PRD C.1)', () => {
  it('a staff sign-in gets a 12-hour session; a student keeps 30 days; two devices coexist', async () => {
    const a = await signUp('staff@example.com');
    await promote(a.user.id, 'CONTENT_EDITOR');
    await signUp('stu@example.com');
    const staff = await signIn('staff@example.com');
    const stu = await signIn('stu@example.com');
    const ss = await prisma.session.findFirstOrThrow({ where: { token: staff.token } });
    const sd = await prisma.session.findFirstOrThrow({ where: { token: stu.token } });
    expect(hoursFromNow(ss.expiresAt)).toBeLessThan(12.01);
    expect(hoursFromNow(sd.expiresAt)).toBeGreaterThan(29 * 24);
    await signIn('stu@example.com');
    expect(await prisma.session.count({ where: { user: { email: 'stu@example.com' } } })).toBe(3); // signup + 2 sign-ins
  });

  it('staff sign-in writes an auth.staff_login audit row; student sign-in does not', async () => {
    const a = await signUp('staff2@example.com');
    const stu = await signUp('stu2@example.com');
    await promote(a.user.id, 'ADMIN');
    await signIn('staff2@example.com');
    await signIn('stu2@example.com');
    const rows = await prisma.auditLog.findMany({
      where: { action: 'auth.staff_login', entityId: a.user.id },
    });
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0]).toMatchObject({ actorId: a.user.id, actorRole: 'ADMIN' });
    expect(
      await prisma.auditLog.count({ where: { action: 'auth.staff_login', entityId: stu.user.id } }),
    ).toBe(0);
  });
});

describe('suspended and forced-reset accounts', () => {
  it('suspended user: correct password -> ACCOUNT_SUSPENDED, no session; wrong password -> generic failure (no status leak)', async () => {
    const r = await signUp('sus@example.com');
    await prisma.session.deleteMany();
    await prisma.user.update({ where: { id: r.user.id }, data: { status: 'SUSPENDED' } });
    expect(await errCode(signIn('sus@example.com'))).toBe('ACCOUNT_SUSPENDED');
    expect(await errCode(signIn('sus@example.com', 'wrong password!!'))).toBe(
      'INVALID_EMAIL_OR_PASSWORD',
    );
    expect(await prisma.session.count()).toBe(0);
  });

  it('deleted user (OV-20): correct password -> the same neutral refusal as a suspension, no session; wrong password -> generic failure', async () => {
    const r = await signUp('gone@example.com');
    await prisma.session.deleteMany();
    await prisma.user.update({
      where: { id: r.user.id },
      data: { status: 'DELETED', deleteRequestedAt: new Date() },
    });
    expect(await errCode(signIn('gone@example.com'))).toBe('ACCOUNT_SUSPENDED');
    expect(await errCode(signIn('gone@example.com', 'wrong password!!'))).toBe(
      'INVALID_EMAIL_OR_PASSWORD',
    );
    expect(await prisma.session.count()).toBe(0);
  });

  it('mustChangePassword blocks password sign-in until a reset, which clears the flag', async () => {
    const r = await signUp('force@example.com');
    await prisma.session.deleteMany();
    await prisma.user.update({ where: { id: r.user.id }, data: { mustChangePassword: true } });
    expect(await errCode(signIn('force@example.com'))).toBe('PASSWORD_RESET_REQUIRED');

    jobs = [];
    await auth.api.requestPasswordReset({
      body: { email: 'force@example.com', redirectTo: '/reset-password' },
    });
    const token = tokenFrom((jobs[0] as { url: string }).url);
    await auth.api.resetPassword({ body: { newPassword: 'a brand new password', token } });
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: r.user.id } })).mustChangePassword,
    ).toBe(false);
    expect(await errCode(signIn('force@example.com', 'a brand new password'))).toBe('ok');
  });
});

describe('password reset (PRD C.1)', () => {
  it('link valid 30 minutes; unknown email is answered identically and sends nothing', async () => {
    await signUp('reset@example.com');
    jobs = [];
    const known = await auth.api.requestPasswordReset({
      body: { email: 'reset@example.com', redirectTo: '/reset-password' },
    });
    const unknown = await auth.api.requestPasswordReset({
      body: { email: 'nobody@example.com', redirectTo: '/reset-password' },
    });
    expect(unknown).toEqual(known);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ kind: 'reset-password', to: 'reset@example.com' });
    const v = await prisma.verification.findFirstOrThrow({
      where: { identifier: { startsWith: 'reset-password:' } },
    });
    expect(hoursFromNow(v.expiresAt) * 60).toBeGreaterThan(29);
    expect(hoursFromNow(v.expiresAt) * 60).toBeLessThan(30.1);
  });

  it('student: 8 characters ok, 7 rejected. Staff: 12 required (11 rejected). Reset revokes sessions', async () => {
    const stu = await signUp('s8@example.com');
    const staff = await signUp('s12@example.com');
    await promote(staff.user.id, 'CONTENT_ADMIN');

    const tokenFor = async (email: string) => {
      jobs = [];
      await auth.api.requestPasswordReset({ body: { email, redirectTo: '/reset-password' } });
      return tokenFrom((jobs[0] as { url: string }).url);
    };

    let t = await tokenFor('s8@example.com');
    expect(
      await errCode(auth.api.resetPassword({ body: { newPassword: '1234567', token: t } })),
    ).not.toBe('ok');
    expect(
      await errCode(auth.api.resetPassword({ body: { newPassword: '12345678', token: t } })),
    ).toBe('ok');
    expect(await prisma.session.count({ where: { userId: stu.user.id } })).toBe(0);

    t = await tokenFor('s12@example.com');
    expect(
      await errCode(auth.api.resetPassword({ body: { newPassword: '12345678901', token: t } })),
    ).toBe('PASSWORD_TOO_SHORT_STAFF');
    // The rejected attempt did not consume the token.
    expect(
      await errCode(auth.api.resetPassword({ body: { newPassword: '123456789012', token: t } })),
    ).toBe('ok');
  });

  it('a reset token cannot be used twice', async () => {
    await signUp('once@example.com');
    jobs = [];
    await auth.api.requestPasswordReset({
      body: { email: 'once@example.com', redirectTo: '/reset-password' },
    });
    const t = tokenFrom((jobs[0] as { url: string }).url);
    expect(
      await errCode(
        auth.api.resetPassword({ body: { newPassword: 'first new password', token: t } }),
      ),
    ).toBe('ok');
    expect(
      await errCode(
        auth.api.resetPassword({ body: { newPassword: 'second new password', token: t } }),
      ),
    ).not.toBe('ok');
  });
});

describe('Google sign-in (mock OIDC; PRD C.1 linking rule)', () => {
  const google = (email: string, sub?: string) =>
    auth.api.signInSocial({
      body: { provider: 'google', idToken: { token: idTokenFor(email, sub) } },
    });

  it('does NOT link onto an existing password account (no Account row, no session)', async () => {
    await makeUser(prisma, { email: 'pw@example.com', password: true });
    expect(await errCode(google('pw@example.com'))).toBe('OAUTH_LINK_ERROR');
    const accounts = await prisma.account.findMany({
      where: { user: { email: 'pw@example.com' } },
    });
    expect(accounts.map((a) => a.providerId)).toEqual(['credential']);
    expect(await prisma.session.count()).toBe(0);
  });

  it('a new Google user is created as a verified student with no password', async () => {
    await google('new@example.com', 'g-new');
    const u = await prisma.user.findUniqueOrThrow({
      where: { email: 'new@example.com' },
      include: { roles: true, accounts: true },
    });
    expect(u.emailVerified).toBe(true);
    expect(u.roles.map((r) => r.role)).toEqual(['STUDENT']);
    expect(u.accounts.map((a) => a.providerId)).toEqual(['google']);
  });

  it('a new Google user gets the default Science group (PRD C.1); an email sign-up too', async () => {
    const level = await prisma.level.create({
      data: { id: uuidv7(), code: 'HSC', slug: 'hsc', nameBn: 'এইচএসসি', nameEn: 'HSC' },
    });
    const science = await prisma.studyGroup.create({
      data: {
        id: uuidv7(),
        levelId: level.id,
        code: 'SCIENCE',
        nameBn: 'বিজ্ঞান',
        nameEn: 'Science',
      },
    });
    try {
      await google('grp@example.com', 'g-grp');
      const g = await prisma.user.findUniqueOrThrow({ where: { email: 'grp@example.com' } });
      expect(g.groupId).toBe(science.id);
      await signUp('mail-grp@example.com');
      const m = await prisma.user.findUniqueOrThrow({ where: { email: 'mail-grp@example.com' } });
      expect(m.groupId).toBe(science.id);
    } finally {
      await wipeUsers(prisma);
      await prisma.studyGroup.deleteMany();
      await prisma.level.deleteMany();
    }
  });

  it('a Google sign-up still works when no Science group is seeded (group stays empty)', async () => {
    await google('nogrp@example.com', 'g-nogrp');
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'nogrp@example.com' } });
    expect(u.groupId).toBeNull();
  });

  it('a deleted Google user cannot sign in either', async () => {
    await google('gd@example.com', 'g-d');
    await prisma.session.deleteMany();
    await prisma.user.update({
      where: { email: 'gd@example.com' },
      data: { status: 'DELETED', deleteRequestedAt: new Date() },
    });
    expect(await errCode(google('gd@example.com', 'g-d'))).toBe('ACCOUNT_SUSPENDED');
    expect(await prisma.session.count()).toBe(0);
  });

  it('a suspended Google user cannot sign in', async () => {
    await google('gs@example.com', 'g-s');
    await prisma.session.deleteMany();
    await prisma.user.update({ where: { email: 'gs@example.com' }, data: { status: 'SUSPENDED' } });
    expect(await errCode(google('gs@example.com', 'g-s'))).toBe('ACCOUNT_SUSPENDED');
    expect(await prisma.session.count()).toBe(0);
  });
});

describe('failed staff sign-ins (PRD L.12, approved: log + counter, no AuditLog rows)', () => {
  it('logs auth.staff_login_failed for staff, raises auth.staff_login_alert past 5, writes no audit rows, ignores students', async () => {
    const staff = await signUp('boss@example.com');
    await promote(staff.user.id, 'ADMIN');
    await signUp('plain@example.com');
    await prisma.session.deleteMany();
    const auditBefore = await prisma.auditLog.count();

    for (let i = 0; i < 6; i++) await errCode(signIn('boss@example.com', 'wrong password!!'));
    for (let i = 0; i < 3; i++) await errCode(signIn('plain@example.com', 'wrong password!!'));

    const failed = logs.filter((l) => l['msg'] === 'auth.staff_login_failed');
    expect(failed).toHaveLength(6);
    expect(failed.every((l) => l['userId'] === staff.user.id)).toBe(true);
    expect(logs.filter((l) => l['msg'] === 'auth.staff_login_alert')).toHaveLength(1);
    expect(await prisma.auditLog.count()).toBe(auditBefore);
    expect(JSON.stringify(logs)).not.toContain('boss@example.com'); // no email in logs
  });
});
