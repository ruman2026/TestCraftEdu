import {
  applyRoleGrant,
  highestRole,
  STAFF_ROLES,
  writeAudit,
  type PrismaClient,
  type Role,
} from '@hsc/db';
import { authorize, type AuthUser } from './authorize';
import { DomainError } from './errors';
import { reauthorize } from './reauthorize';
import { invalidateUserCache } from './user-context';

export interface ActorContext {
  user: AuthUser;
  /** HMAC of the client IP (never the raw IP). */
  ipHash: string | null;
}

type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/** Row locks make concurrent changes to one user, and to the set of Super Admins, serialize. */
async function lockUser(tx: Tx, userId: string): Promise<void> {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
  if (rows.length === 0) throw new DomainError('NOT_FOUND');
}

async function lockSuperAdmins(tx: Tx): Promise<void> {
  await tx.$queryRaw`SELECT "userId" FROM "UserRole" WHERE "role" = 'SUPER_ADMIN' ORDER BY "userId" FOR UPDATE`;
}

/** Active Super Admins other than `excludeUserId`. Call after `lockSuperAdmins`. */
async function otherActiveSuperAdmins(tx: Tx, excludeUserId: string): Promise<number> {
  return tx.userRole.count({
    where: { role: 'SUPER_ADMIN', userId: { not: excludeUserId }, user: { status: 'ACTIVE' } },
  });
}

/**
 * PRD C.1 / I.6 (UI inventory OV-32). Suspends a user, revokes every session of theirs and records the audit row in the
 * same transaction (D.10). `invalidateUserCache` runs after the transaction, unconditionally, so the suspended user's
 * next request is a 401 (C.1 acceptance).
 *
 * Refused: yourself, and ANY Super Admin (P2-S9b founder rule). To suspend a Super Admin, remove the role first in
 * OV-31, which itself keeps the last Super Admin in place. A user who asked to be deleted is not touched here.
 */
export async function suspendUser(
  prisma: PrismaClient,
  actor: ActorContext,
  input: { targetUserId: string; reason: string },
): Promise<{ changed: boolean }> {
  // Cheap early refusal from the cached actor (also covers `targetUserId === self`); the transaction re-reads the roles.
  precheck(actor, input.targetUserId);
  try {
    return await prisma.$transaction(async (tx) => {
      const me = await reauthorize(tx, actor.user.id, 'user.suspend', {
        targetUserId: input.targetUserId,
      });
      await lockUser(tx, input.targetUserId);
      const target = await tx.user.findUniqueOrThrow({
        where: { id: input.targetUserId },
        select: { status: true, roles: { select: { role: true } } },
      });
      if (target.status === 'DELETED') throw new DomainError('NOT_FOUND');
      if (target.status === 'SUSPENDED') return { changed: false };
      if (target.roles.some((r) => r.role === 'SUPER_ADMIN'))
        throw new DomainError('SUPER_ADMIN_PROTECTED');
      await tx.user.update({ where: { id: input.targetUserId }, data: { status: 'SUSPENDED' } });
      const { count } = await tx.session.deleteMany({ where: { userId: input.targetUserId } });
      await writeAudit(tx, {
        actorId: me.id,
        actorRole: highestRole(me.roles),
        action: 'user.suspend',
        entityType: 'User',
        entityId: input.targetUserId,
        before: { status: target.status },
        after: { status: 'SUSPENDED', reason: input.reason, sessionsRevoked: count },
        ipHash: actor.ipHash,
      });
      return { changed: true };
    });
  } finally {
    invalidateUserCache(input.targetUserId);
  }
}

function precheck(actor: ActorContext, targetUserId: string): void {
  if (!authorize(actor.user, 'user.suspend', { targetUserId }).ok) {
    throw new DomainError('FORBIDDEN');
  }
}

/**
 * OV-32 restore: SUSPENDED -> ACTIVE. Sessions were revoked when the account was suspended, so the person signs in
 * again. Idempotent for an ACTIVE account (no second audit row).
 */
export async function restoreUser(
  prisma: PrismaClient,
  actor: ActorContext,
  input: { targetUserId: string; reason: string },
): Promise<{ changed: boolean }> {
  precheck(actor, input.targetUserId);
  try {
    return await prisma.$transaction(async (tx) => {
      const me = await reauthorize(tx, actor.user.id, 'user.suspend', {
        targetUserId: input.targetUserId,
      });
      await lockUser(tx, input.targetUserId);
      const target = await tx.user.findUniqueOrThrow({
        where: { id: input.targetUserId },
        select: { status: true },
      });
      if (target.status === 'DELETED') throw new DomainError('NOT_FOUND');
      if (target.status === 'ACTIVE') return { changed: false };
      await tx.user.update({ where: { id: input.targetUserId }, data: { status: 'ACTIVE' } });
      await writeAudit(tx, {
        actorId: me.id,
        actorRole: highestRole(me.roles),
        action: 'user.restore',
        entityType: 'User',
        entityId: input.targetUserId,
        before: { status: target.status },
        after: { status: 'ACTIVE', reason: input.reason },
        ipHash: actor.ipHash,
      });
      return { changed: true };
    });
  } finally {
    invalidateUserCache(input.targetUserId);
  }
}

export interface AccessChange {
  targetUserId: string;
  grant?: readonly Role[];
  revoke?: readonly Role[];
  /**
   * The full desired set of Content Editor subject ids. Omit to leave assignments alone. An EMPTY set means "all
   * subjects" (PRD C.0), so clearing it widens the editor's access; OV-31 says so before confirming.
   */
  subjectIds?: readonly string[];
  reason?: string;
}

export interface AccessResult {
  changed: boolean;
  rolesChanged: boolean;
  subjectsChanged: boolean;
}

/**
 * OV-31 (Super Admin only, PRD C.1, J.13): grant and remove roles and set a Content Editor's subject assignments in ONE
 * transaction, with one audit row per change, then `invalidateUserCache`. Rules:
 * - everyone keeps STUDENT; the last active Super Admin and your own Super Admin role cannot be removed;
 * - promoting a password-only account to staff sets `mustChangePassword` and revokes its sessions;
 * - removing ANY staff role revokes the user's sessions (C.1: "revoke staff sessions when a staff role is removed");
 * - removing Content Editor clears the subject assignments so a later re-grant does not silently inherit a stale scope;
 * - subject assignments need the Content Editor role (NOT_EDITOR otherwise) and existing subjects (INVALID_SUBJECT).
 */
export async function updateUserAccess(
  prisma: PrismaClient,
  actor: ActorContext,
  input: AccessChange,
): Promise<AccessResult> {
  if (!authorize(actor.user, 'role.assign', { targetUserId: input.targetUserId }).ok) {
    throw new DomainError('FORBIDDEN');
  }
  const grant = [...new Set(input.grant ?? [])];
  const revoke = [...new Set(input.revoke ?? [])];
  if (revoke.includes('STUDENT')) throw new DomainError('STUDENT_ROLE_REQUIRED');
  if (revoke.includes('SUPER_ADMIN') && input.targetUserId === actor.user.id) {
    throw new DomainError('CANNOT_CHANGE_OWN_SUPER_ADMIN');
  }
  const wantedSubjects =
    input.subjectIds === undefined ? undefined : [...new Set(input.subjectIds)];
  try {
    return await prisma.$transaction(async (tx) => {
      const me = await reauthorize(tx, actor.user.id, 'role.assign', {
        targetUserId: input.targetUserId,
      });
      await lockSuperAdmins(tx);
      await lockUser(tx, input.targetUserId);

      let roles: Role[] = (
        await tx.userRole.findMany({
          where: { userId: input.targetUserId },
          select: { role: true },
        })
      ).map((r) => r.role);
      const entries: {
        action: 'role.grant' | 'role.revoke';
        role: Role;
        before: Role[];
        after: Role[];
        mustChangePassword: boolean;
        sessionsRevoked: number;
      }[] = [];
      let staffRemoved = false;

      for (const role of revoke) {
        if (!roles.includes(role)) continue;
        if (
          role === 'SUPER_ADMIN' &&
          (await otherActiveSuperAdmins(tx, input.targetUserId)) === 0
        ) {
          throw new DomainError('LAST_SUPER_ADMIN');
        }
        await tx.userRole.delete({
          where: { userId_role: { userId: input.targetUserId, role } },
        });
        const after = roles.filter((r) => r !== role);
        entries.push({
          action: 'role.revoke',
          role,
          before: roles,
          after,
          mustChangePassword: false,
          sessionsRevoked: 0,
        });
        roles = after;
        if (STAFF_ROLES.includes(role)) staffRemoved = true;
      }

      for (const role of grant) {
        const g = await applyRoleGrant(tx, {
          userId: input.targetUserId,
          role,
          grantedById: me.id,
        });
        if (!g.changed) continue;
        entries.push({
          action: 'role.grant',
          role,
          before: g.rolesBefore,
          after: g.rolesAfter,
          mustChangePassword: g.mustChangePassword,
          sessionsRevoked: g.sessionsRevoked,
        });
        roles = g.rolesAfter;
      }

      if (staffRemoved) {
        const { count } = await tx.session.deleteMany({ where: { userId: input.targetUserId } });
        // Recorded once, on the last role row of the operation.
        const last = entries[entries.length - 1];
        if (last) last.sessionsRevoked += count;
      }

      // Subject assignments, after the roles so the final role set decides what is allowed.
      const existing = (
        await tx.editorSubjectAssignment.findMany({
          where: { userId: input.targetUserId },
          select: { subjectId: true },
        })
      )
        .map((a) => a.subjectId)
        .sort();
      let nextSubjects = existing;
      if (!roles.includes('CONTENT_EDITOR')) {
        if (wantedSubjects !== undefined && wantedSubjects.length > 0)
          throw new DomainError('NOT_EDITOR');
        nextSubjects = [];
      } else if (wantedSubjects !== undefined) {
        if (wantedSubjects.length > 0) {
          const found = await tx.subject.count({ where: { id: { in: wantedSubjects } } });
          if (found !== wantedSubjects.length) throw new DomainError('INVALID_SUBJECT');
        }
        nextSubjects = [...wantedSubjects].sort();
      }
      const removed = existing.filter((s) => !nextSubjects.includes(s));
      const added = nextSubjects.filter((s) => !existing.includes(s));
      if (removed.length > 0)
        await tx.editorSubjectAssignment.deleteMany({
          where: { userId: input.targetUserId, subjectId: { in: removed } },
        });
      if (added.length > 0)
        await tx.editorSubjectAssignment.createMany({
          data: added.map((subjectId) => ({ userId: input.targetUserId, subjectId })),
        });

      for (const e of entries) {
        await writeAudit(tx, {
          actorId: me.id,
          actorRole: highestRole(me.roles),
          action: e.action,
          entityType: 'User',
          entityId: input.targetUserId,
          before: { roles: e.before },
          after: {
            roles: e.after,
            role: e.role,
            ...(input.reason ? { reason: input.reason } : {}),
            mustChangePassword: e.mustChangePassword,
            sessionsRevoked: e.sessionsRevoked,
          },
          ipHash: actor.ipHash,
        });
      }
      const subjectsChanged = removed.length > 0 || added.length > 0;
      if (subjectsChanged) {
        await writeAudit(tx, {
          actorId: me.id,
          actorRole: highestRole(me.roles),
          action: 'editor.subjects.set',
          entityType: 'User',
          entityId: input.targetUserId,
          before: { subjectIds: existing },
          after: {
            subjectIds: nextSubjects,
            ...(input.reason ? { reason: input.reason } : {}),
          },
          ipHash: actor.ipHash,
        });
      }
      return {
        changed: entries.length > 0 || subjectsChanged,
        rolesChanged: entries.length > 0,
        subjectsChanged,
      };
    });
  } finally {
    invalidateUserCache(input.targetUserId);
  }
}

/** Grant or revoke ONE role (the single-role form of `updateUserAccess`). */
export async function changeUserRole(
  prisma: PrismaClient,
  actor: ActorContext,
  input: { targetUserId: string; role: Role; change: 'grant' | 'revoke'; reason?: string },
): Promise<{ changed: boolean }> {
  const r = await updateUserAccess(prisma, actor, {
    targetUserId: input.targetUserId,
    ...(input.change === 'grant' ? { grant: [input.role] } : { revoke: [input.role] }),
    ...(input.reason ? { reason: input.reason } : {}),
  });
  return { changed: r.changed };
}
