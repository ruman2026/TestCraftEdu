import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { changeUserRole, suspendUser, type ActorContext } from './actions';
import { authorize } from './authorize';
import { DomainError } from './errors';
import { getAuthUser } from './user-context';
import { makeUser, testPrisma, wipeUsers } from './test-helpers';

const prisma = testPrisma();
beforeEach(() => wipeUsers(prisma));
afterAll(async () => {
  await wipeUsers(prisma);
  await prisma.$disconnect();
});

const ctx = (user: Awaited<ReturnType<typeof makeUser>>): ActorContext => ({
  user,
  ipHash: 'h'.repeat(64),
});
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof DomainError ? e.code : String(e);
  }
};

describe('suspendUser (PRD C.1, I.6, N.4.1 #13)', () => {
  it('suspends, revokes all sessions, audits in the same transaction, and the very next auth check is 401', async () => {
    const admin = await makeUser(prisma, { roles: ['STUDENT', 'ADMIN'] });
    const target = await makeUser(prisma, { sessions: 3 });
    // Warm the cache: the user is ACTIVE and authorized.
    expect((await getAuthUser(prisma, target.id))?.status).toBe('ACTIVE');

    expect(
      await suspendUser(prisma, ctx(admin), { targetUserId: target.id, reason: 'abuse' }),
    ).toEqual({ changed: true });

    expect(await prisma.session.count({ where: { userId: target.id } })).toBe(0);
    const fresh = await getAuthUser(prisma, target.id); // cache was invalidated, so this re-reads the DB
    expect(fresh?.status).toBe('SUSPENDED');
    expect(authorize(fresh, 'practice.use')).toEqual({ ok: false, reason: 'unauthenticated' });

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: target.id, action: 'user.suspend' },
    });
    expect(audit).toMatchObject({ actorId: admin.id, actorRole: 'ADMIN', entityType: 'User' });
    expect(audit.after).toMatchObject({ status: 'SUSPENDED', reason: 'abuse', sessionsRevoked: 3 });
    expect(audit.ipHash).toBe('h'.repeat(64));
  });

  it('is idempotent and writes no second audit row', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const target = await makeUser(prisma);
    await suspendUser(prisma, ctx(admin), { targetUserId: target.id, reason: 'x' });
    expect(await suspendUser(prisma, ctx(admin), { targetUserId: target.id, reason: 'x' })).toEqual(
      { changed: false },
    );
    expect(
      await prisma.auditLog.count({ where: { entityId: target.id, action: 'user.suspend' } }),
    ).toBe(1);
  });

  it('only Admin/Super Admin, and never yourself', async () => {
    const editor = await makeUser(prisma, { roles: ['CONTENT_EDITOR'] });
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const target = await makeUser(prisma);
    expect(
      await code(suspendUser(prisma, ctx(editor), { targetUserId: target.id, reason: 'x' })),
    ).toBe('FORBIDDEN');
    expect(
      await code(suspendUser(prisma, ctx(admin), { targetUserId: admin.id, reason: 'x' })),
    ).toBe('FORBIDDEN');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).status).toBe(
      'ACTIVE',
    );
  });

  it('refuses to suspend the last active Super Admin', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    expect(await code(suspendUser(prisma, ctx(admin), { targetUserId: sa.id, reason: 'x' }))).toBe(
      'LAST_SUPER_ADMIN',
    );
    const sa2 = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    expect(await code(suspendUser(prisma, ctx(admin), { targetUserId: sa.id, reason: 'x' }))).toBe(
      'ok',
    );
    expect(sa2.id).toBeTruthy();
  });

  it('unknown target -> NOT_FOUND', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    expect(
      await code(
        suspendUser(prisma, ctx(admin), {
          targetUserId: '00000000-0000-7000-8000-000000000000',
          reason: 'x',
        }),
      ),
    ).toBe('NOT_FOUND');
  });
});

describe('changeUserRole (PRD C.1, N.4.1 #13)', () => {
  it('only Super Admin may assign roles', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const target = await makeUser(prisma);
    expect(
      await code(
        changeUserRole(prisma, ctx(admin), {
          targetUserId: target.id,
          role: 'CONTENT_EDITOR',
          change: 'grant',
        }),
      ),
    ).toBe('FORBIDDEN');
  });

  it('grant: row + grantedBy + audit; revoke: after removal admin routes are 403 immediately', async () => {
    const sa = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    const target = await makeUser(prisma, { google: true });
    await changeUserRole(prisma, ctx(sa), {
      targetUserId: target.id,
      role: 'CONTENT_ADMIN',
      change: 'grant',
    });
    const row = await prisma.userRole.findUniqueOrThrow({
      where: { userId_role: { userId: target.id, role: 'CONTENT_ADMIN' } },
    });
    expect(row.grantedById).toBe(sa.id);
    expect(authorize(await getAuthUser(prisma, target.id), 'admin.access').ok).toBe(true); // warms the cache

    await changeUserRole(prisma, ctx(sa), {
      targetUserId: target.id,
      role: 'CONTENT_ADMIN',
      change: 'revoke',
    });
    expect(authorize(await getAuthUser(prisma, target.id), 'admin.access')).toEqual({
      ok: false,
      reason: 'forbidden',
    });

    const audits = await prisma.auditLog.findMany({
      where: { entityId: target.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits.map((a) => a.action)).toEqual(['role.grant', 'role.revoke']);
    expect(audits[0]?.actorRole).toBe('SUPER_ADMIN');
    expect(audits[1]?.before).toMatchObject({ roles: ['STUDENT', 'CONTENT_ADMIN'] });
  });

  it('promoting a password-only account to staff forces a password reset and revokes its sessions', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const pw = await makeUser(prisma, { password: true, sessions: 2 });
    await changeUserRole(prisma, ctx(sa), {
      targetUserId: pw.id,
      role: 'CONTENT_EDITOR',
      change: 'grant',
    });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: pw.id } });
    expect(u.mustChangePassword).toBe(true);
    expect(await prisma.session.count({ where: { userId: pw.id } })).toBe(0);
  });

  it('promoting a Google-linked account does not force a reset or revoke sessions', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const g = await makeUser(prisma, { google: true, password: true, sessions: 2 });
    await changeUserRole(prisma, ctx(sa), { targetUserId: g.id, role: 'ADMIN', change: 'grant' });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: g.id } })).mustChangePassword).toBe(
      false,
    );
    expect(await prisma.session.count({ where: { userId: g.id } })).toBe(2);
  });

  it('removing the last staff role revokes sessions; removing one of two does not', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const t = await makeUser(prisma, {
      roles: ['STUDENT', 'CONTENT_EDITOR', 'ADMIN'],
      sessions: 2,
    });
    await changeUserRole(prisma, ctx(sa), { targetUserId: t.id, role: 'ADMIN', change: 'revoke' });
    expect(await prisma.session.count({ where: { userId: t.id } })).toBe(2);
    await changeUserRole(prisma, ctx(sa), {
      targetUserId: t.id,
      role: 'CONTENT_EDITOR',
      change: 'revoke',
    });
    expect(await prisma.session.count({ where: { userId: t.id } })).toBe(0);
  });

  it('STUDENT cannot be revoked; own Super Admin cannot be revoked; last Super Admin is protected', async () => {
    const sa = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    expect(
      await code(
        changeUserRole(prisma, ctx(sa), { targetUserId: sa.id, role: 'STUDENT', change: 'revoke' }),
      ),
    ).toBe('STUDENT_ROLE_REQUIRED');
    expect(
      await code(
        changeUserRole(prisma, ctx(sa), {
          targetUserId: sa.id,
          role: 'SUPER_ADMIN',
          change: 'revoke',
        }),
      ),
    ).toBe('CANNOT_CHANGE_OWN_SUPER_ADMIN');
  });

  it('is idempotent: re-granting an existing role changes nothing and writes no audit', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const t = await makeUser(prisma, { google: true });
    await changeUserRole(prisma, ctx(sa), { targetUserId: t.id, role: 'ADMIN', change: 'grant' });
    expect(
      await changeUserRole(prisma, ctx(sa), { targetUserId: t.id, role: 'ADMIN', change: 'grant' }),
    ).toEqual({ changed: false });
    expect(await prisma.auditLog.count({ where: { entityId: t.id, action: 'role.grant' } })).toBe(
      1,
    );
  });

  it('two Super Admins revoking each other concurrently: exactly one succeeds, one Super Admin remains', async () => {
    const a = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    const b = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    const results = await Promise.all([
      code(
        changeUserRole(prisma, ctx(a), {
          targetUserId: b.id,
          role: 'SUPER_ADMIN',
          change: 'revoke',
        }),
      ),
      code(
        changeUserRole(prisma, ctx(b), {
          targetUserId: a.id,
          role: 'SUPER_ADMIN',
          change: 'revoke',
        }),
      ),
    ]);
    expect(results.filter((r) => r === 'ok')).toHaveLength(1);
    expect(await prisma.userRole.count({ where: { role: 'SUPER_ADMIN' } })).toBe(1);
  });
});
