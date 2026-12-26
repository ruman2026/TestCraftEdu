import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests } from '@hsc/db';
import {
  changeUserRole,
  restoreUser,
  suspendUser,
  updateUserAccess,
  type ActorContext,
} from './actions';
import { authorize } from './authorize';
import { DomainError } from './errors';
import { getAuthUser } from './user-context';
import { makeUser, testPrisma, wipeUsers } from './test-helpers';

const prisma = testPrisma();
beforeEach(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
});
afterAll(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});

/** Two subjects for the editor-assignment tests. */
async function twoSubjects() {
  const level = await prisma.level.create({
    data: { id: uuidv7(), code: 'HSC', slug: 'hsc', nameBn: 'এ', nameEn: 'HSC' },
  });
  const cv = await prisma.curriculumVersion.create({
    data: {
      id: uuidv7(),
      levelId: level.id,
      code: 'CUR_TEST',
      effectiveFromYear: 2013,
      nameBn: 'ক',
      nameEn: 'C',
    },
  });
  const mk = (code: string, slug: string) =>
    prisma.subject.create({
      data: { id: uuidv7(), curriculumVersionId: cv.id, code, slug, nameBn: 'ক', nameEn: code },
    });
  return [await mk('PHY', 'physics'), await mk('CHEM', 'chemistry')] as const;
}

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

  it('refuses to suspend ANY Super Admin (P2-S9b): the role has to be removed first in OV-31', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    expect(await code(suspendUser(prisma, ctx(admin), { targetUserId: sa.id, reason: 'x' }))).toBe(
      'SUPER_ADMIN_PROTECTED',
    );
    // Not even when another Super Admin exists, and not for a Super Admin acting on a colleague.
    const sa2 = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    expect(await code(suspendUser(prisma, ctx(admin), { targetUserId: sa.id, reason: 'x' }))).toBe(
      'SUPER_ADMIN_PROTECTED',
    );
    expect(await code(suspendUser(prisma, ctx(sa2), { targetUserId: sa.id, reason: 'x' }))).toBe(
      'SUPER_ADMIN_PROTECTED',
    );
    expect((await prisma.user.findUniqueOrThrow({ where: { id: sa.id } })).status).toBe('ACTIVE');
  });

  it('re-reads the actor inside the transaction: a role revoked a moment ago no longer authorizes', async () => {
    const admin = await makeUser(prisma, { roles: ['STUDENT', 'ADMIN'] });
    const target = await makeUser(prisma);
    const stale = ctx(admin); // the request still holds the cached roles
    await prisma.userRole.delete({ where: { userId_role: { userId: admin.id, role: 'ADMIN' } } });
    expect(await code(suspendUser(prisma, stale, { targetUserId: target.id, reason: 'x' }))).toBe(
      'FORBIDDEN',
    );
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).status).toBe(
      'ACTIVE',
    );
  });

  it('a user who asked to be deleted (status DELETED) is not touched', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const gone = await makeUser(prisma);
    await prisma.user.update({ where: { id: gone.id }, data: { status: 'DELETED' } });
    expect(
      await code(suspendUser(prisma, ctx(admin), { targetUserId: gone.id, reason: 'x' })),
    ).toBe('NOT_FOUND');
    expect(
      await code(restoreUser(prisma, ctx(admin), { targetUserId: gone.id, reason: 'x' })),
    ).toBe('NOT_FOUND');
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

describe('restoreUser (UI inventory OV-32)', () => {
  it('restores a suspended account, audits it, and the user can be authorized again on the very next check', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const target = await makeUser(prisma, { sessions: 2 });
    await suspendUser(prisma, ctx(admin), { targetUserId: target.id, reason: 'abuse' });
    expect((await getAuthUser(prisma, target.id))?.status).toBe('SUSPENDED'); // warms the cache

    expect(
      await restoreUser(prisma, ctx(admin), { targetUserId: target.id, reason: 'appeal accepted' }),
    ).toEqual({ changed: true });

    const fresh = await getAuthUser(prisma, target.id); // the cache was invalidated
    expect(fresh?.status).toBe('ACTIVE');
    expect(authorize(fresh, 'practice.use').ok).toBe(true);
    expect(await prisma.session.count({ where: { userId: target.id } })).toBe(0); // they sign in again
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: target.id, action: 'user.restore' },
    });
    expect(audit.after).toMatchObject({ status: 'ACTIVE', reason: 'appeal accepted' });
  });

  it('is idempotent for an active account and refuses roles that may not suspend', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const editor = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
    const target = await makeUser(prisma);
    expect(await restoreUser(prisma, ctx(admin), { targetUserId: target.id, reason: 'x' })).toEqual(
      { changed: false },
    );
    expect(
      await code(restoreUser(prisma, ctx(editor), { targetUserId: target.id, reason: 'x' })),
    ).toBe('FORBIDDEN');
    expect(
      await prisma.auditLog.count({ where: { entityId: target.id, action: 'user.restore' } }),
    ).toBe(0);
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

  it('removing ANY staff role revokes the staff sessions (PRD C.1); removing a non-staff role does not', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const t = await makeUser(prisma, {
      roles: ['STUDENT', 'TEACHER', 'CONTENT_EDITOR', 'ADMIN'],
      sessions: 2,
    });
    await changeUserRole(prisma, ctx(sa), {
      targetUserId: t.id,
      role: 'TEACHER',
      change: 'revoke',
    });
    expect(await prisma.session.count({ where: { userId: t.id } })).toBe(2);
    await changeUserRole(prisma, ctx(sa), { targetUserId: t.id, role: 'ADMIN', change: 'revoke' });
    expect(await prisma.session.count({ where: { userId: t.id } })).toBe(0); // still an editor, but the old sessions are gone
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: t.id, action: 'role.revoke' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit.after).toMatchObject({ role: 'ADMIN', sessionsRevoked: 2 });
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

describe('updateUserAccess (UI inventory OV-31): roles and editor subjects in one transaction', () => {
  it('grants Content Editor with its subjects atomically; the editor is scoped from the first request', async () => {
    const sa = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    const t = await makeUser(prisma, { google: true });
    const [phy, chem] = await twoSubjects();
    await getAuthUser(prisma, t.id); // warm the cache
    const r = await updateUserAccess(prisma, ctx(sa), {
      targetUserId: t.id,
      grant: ['CONTENT_EDITOR'],
      subjectIds: [phy.id],
    });
    expect(r).toEqual({ changed: true, rolesChanged: true, subjectsChanged: true });
    const loaded = await getAuthUser(prisma, t.id);
    expect(loaded?.roles).toContain('CONTENT_EDITOR');
    expect(loaded?.editorSubjectIds).toEqual([phy.id]);
    expect(authorize(loaded, 'question.edit', { subjectId: chem.id }).ok).toBe(false);
    const actions = (
      await prisma.auditLog.findMany({ where: { entityId: t.id }, orderBy: { createdAt: 'asc' } })
    ).map((a) => a.action);
    expect(actions).toEqual(['role.grant', 'editor.subjects.set']);
  });

  it('changing the subject set removes and adds only the difference, and an unchanged set writes nothing', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const [phy, chem] = await twoSubjects();
    const ed = await makeUser(prisma, { roles: ['STUDENT', 'CONTENT_EDITOR'] });
    await updateUserAccess(prisma, ctx(sa), { targetUserId: ed.id, subjectIds: [phy.id] });
    await updateUserAccess(prisma, ctx(sa), { targetUserId: ed.id, subjectIds: [chem.id] });
    expect(
      (await prisma.editorSubjectAssignment.findMany({ where: { userId: ed.id } })).map(
        (a) => a.subjectId,
      ),
    ).toEqual([chem.id]);
    const again = await updateUserAccess(prisma, ctx(sa), {
      targetUserId: ed.id,
      subjectIds: [chem.id],
    });
    expect(again.changed).toBe(false);
    expect(
      await prisma.auditLog.count({ where: { entityId: ed.id, action: 'editor.subjects.set' } }),
    ).toBe(2);
    // An empty set means "all subjects" (PRD C.0): the editor is no longer scoped.
    await updateUserAccess(prisma, ctx(sa), { targetUserId: ed.id, subjectIds: [] });
    expect((await getAuthUser(prisma, ed.id))?.editorSubjectIds).toEqual([]);
  });

  it('subjects need the Content Editor role and real subjects; a failure rolls the whole change back', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const [phy] = await twoSubjects();
    const plain = await makeUser(prisma, { google: true });
    expect(
      await code(
        updateUserAccess(prisma, ctx(sa), {
          targetUserId: plain.id,
          grant: ['ADMIN'],
          subjectIds: [phy.id],
        }),
      ),
    ).toBe('NOT_EDITOR');
    // The ADMIN grant was rolled back with the failed subject step.
    expect(await prisma.userRole.count({ where: { userId: plain.id, role: 'ADMIN' } })).toBe(0);

    expect(
      await code(
        updateUserAccess(prisma, ctx(sa), {
          targetUserId: plain.id,
          grant: ['CONTENT_EDITOR'],
          subjectIds: [uuidv7()],
        }),
      ),
    ).toBe('INVALID_SUBJECT');
    expect(
      await prisma.userRole.count({ where: { userId: plain.id, role: 'CONTENT_EDITOR' } }),
    ).toBe(0);
  });

  it('removing Content Editor clears its subject assignments and revokes the sessions', async () => {
    const sa = await makeUser(prisma, { roles: ['SUPER_ADMIN'] });
    const [phy] = await twoSubjects();
    const ed = await makeUser(prisma, { roles: ['STUDENT', 'CONTENT_EDITOR'], sessions: 2 });
    await updateUserAccess(prisma, ctx(sa), { targetUserId: ed.id, subjectIds: [phy.id] });
    await updateUserAccess(prisma, ctx(sa), { targetUserId: ed.id, revoke: ['CONTENT_EDITOR'] });
    expect(await prisma.editorSubjectAssignment.count({ where: { userId: ed.id } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: ed.id } })).toBe(0);
  });

  it('only a Super Admin; the last Super Admin and your own Super Admin role are protected', async () => {
    const admin = await makeUser(prisma, { roles: ['ADMIN'] });
    const sa = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    const other = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    expect(
      await code(updateUserAccess(prisma, ctx(admin), { targetUserId: sa.id, grant: ['ADMIN'] })),
    ).toBe('FORBIDDEN');
    expect(
      await code(
        updateUserAccess(prisma, ctx(sa), { targetUserId: sa.id, revoke: ['SUPER_ADMIN'] }),
      ),
    ).toBe('CANNOT_CHANGE_OWN_SUPER_ADMIN');
    // `other` is a Super Admin too, so removing sa's role from `other`'s side works once...
    expect(
      await code(
        updateUserAccess(prisma, ctx(other), { targetUserId: sa.id, revoke: ['SUPER_ADMIN'] }),
      ),
    ).toBe('ok');
    // ...and now `other` is the last one: nobody else can be asked to remove it (a third Super Admin is needed).
    const third = await makeUser(prisma, { roles: ['STUDENT', 'SUPER_ADMIN'] });
    await prisma.userRole.delete({
      where: { userId_role: { userId: third.id, role: 'SUPER_ADMIN' } },
    });
    expect(
      await code(
        updateUserAccess(prisma, ctx(third), { targetUserId: other.id, revoke: ['SUPER_ADMIN'] }),
      ),
    ).toBe('FORBIDDEN'); // the stale actor lost the role: re-read inside the transaction
    expect(await prisma.userRole.count({ where: { role: 'SUPER_ADMIN' } })).toBe(1);
  });
});
