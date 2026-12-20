import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient, generateReferenceCode, uuidv7 } from '@hsc/db';
import { grantRole, parseArgs } from './grant-role';

const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 2);

async function mk(
  email: string,
  opts: { password?: boolean; google?: boolean; status?: 'ACTIVE' | 'SUSPENDED' } = {},
) {
  const id = uuidv7();
  await prisma.user.create({
    data: {
      id,
      displayName: 'T',
      email,
      referenceCode: generateReferenceCode(),
      status: opts.status ?? 'ACTIVE',
      roles: { create: [{ role: 'STUDENT' }] },
      accounts: {
        create: [
          ...(opts.password
            ? [{ providerId: 'credential', accountId: id, password: 'x'.repeat(40) }]
            : []),
          ...(opts.google ? [{ providerId: 'google', accountId: `g${id}` }] : []),
        ],
      },
      sessions: { create: [{ token: `t-${id}`, expiresAt: new Date(Date.now() + 3600_000) }] },
    },
  });
  return id;
}
beforeEach(async () => {
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('parseArgs', () => {
  it('parses and normalises', () => {
    expect(parseArgs(['--email', ' Boss@Example.com ', '--role', 'SUPER_ADMIN'])).toEqual({
      email: 'boss@example.com',
      role: 'SUPER_ADMIN',
    });
  });
  it('rejects bad role, missing args, extra flags and --revoke', () => {
    expect(() => parseArgs(['--email', 'a@b.co', '--role', 'GOD'])).toThrow(/Usage/);
    expect(() => parseArgs(['--email', 'a@b.co'])).toThrow(/Usage/);
    expect(() => parseArgs(['--email', 'a@b.co', '--role', 'ADMIN', '--force', 'x'])).toThrow(
      /Usage/,
    );
    expect(() => parseArgs(['--email', 'a@b.co', '--role', 'ADMIN', '--revoke'])).toThrow(
      /only grants/,
    );
  });
});

describe('grantRole (bootstrap script)', () => {
  it('grants with grantedById null and writes an audit row with a null actor', async () => {
    const id = await mk('boss@example.com', { google: true });
    expect(await grantRole(prisma, 'boss@example.com', 'SUPER_ADMIN')).toMatchObject({
      status: 'granted',
      mustChangePassword: false,
    });
    const role = await prisma.userRole.findUniqueOrThrow({
      where: { userId_role: { userId: id, role: 'SUPER_ADMIN' } },
    });
    expect(role.grantedById).toBeNull();
    const a = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: id, action: 'role.grant' },
    });
    expect(a).toMatchObject({ actorId: null, actorRole: null });
    expect(a.after).toMatchObject({ role: 'SUPER_ADMIN', via: 'admin:grant-role' });
  });

  it('is idempotent', async () => {
    await mk('x@example.com', { google: true });
    await grantRole(prisma, 'x@example.com', 'ADMIN');
    expect(await grantRole(prisma, 'x@example.com', 'ADMIN')).toMatchObject({
      status: 'already-had-role',
    });
    expect(
      await prisma.auditLog.count({
        where: { action: 'role.grant', after: { path: ['via'], equals: 'admin:grant-role' } },
      }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('password-only account promoted to staff: forced reset + sessions revoked (same rule as the app)', async () => {
    const id = await mk('pw@example.com', { password: true });
    const r = await grantRole(prisma, 'pw@example.com', 'CONTENT_EDITOR');
    expect(r).toMatchObject({ mustChangePassword: true, sessionsRevoked: 1 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).mustChangePassword).toBe(true);
  });

  it('case-insensitive email; unknown or inactive users are refused', async () => {
    await mk('Mixed@Example.com', { google: true });
    expect(await grantRole(prisma, 'mixed@example.com', 'CONTENT_ADMIN')).toMatchObject({
      status: 'granted',
    });
    await expect(grantRole(prisma, 'nobody@example.com', 'ADMIN')).rejects.toThrow(/No user/);
    await mk('sus@example.com', { status: 'SUSPENDED' });
    await expect(grantRole(prisma, 'sus@example.com', 'ADMIN')).rejects.toThrow(/not ACTIVE/);
  });
});
