import {
  applyRoleGrant,
  highestRole,
  isStaff,
  writeAudit,
  type PrismaClient,
  type Role,
} from '@hsc/db';
import { authorize, type AuthUser } from './authorize';
import { DomainError } from './errors';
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
 * PRD C.1 / I.6. Suspends a user, revokes every session of theirs and records the audit row in the
 * same transaction (D.10). `invalidateUserCache` runs after the transaction, unconditionally, so the
 * suspended user's next request is a 401 (C.1 acceptance).
 */
export async function suspendUser(
  prisma: PrismaClient,
  actor: ActorContext,
  input: { targetUserId: string; reason: string },
): Promise<{ changed: boolean }> {
  if (!authorize(actor.user, 'user.suspend', { targetUserId: input.targetUserId }).ok) {
    throw new DomainError('FORBIDDEN');
  }
  try {
    return await prisma.$transaction(async (tx) => {
      await lockSuperAdmins(tx);
      await lockUser(tx, input.targetUserId);
      const target = await tx.user.findUniqueOrThrow({
        where: { id: input.targetUserId },
        select: { status: true, roles: { select: { role: true } } },
      });
      if (target.status === 'SUSPENDED') return { changed: false };
      if (
        target.roles.some((r) => r.role === 'SUPER_ADMIN') &&
        (await otherActiveSuperAdmins(tx, input.targetUserId)) === 0
      ) {
        throw new DomainError('LAST_SUPER_ADMIN');
      }
      await tx.user.update({ where: { id: input.targetUserId }, data: { status: 'SUSPENDED' } });
      const { count } = await tx.session.deleteMany({ where: { userId: input.targetUserId } });
      await writeAudit(tx, {
        actorId: actor.user.id,
        actorRole: highestRole(actor.user.roles),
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

/**
 * Grant or revoke one role (Super Admin only, PRD C.1). Rules from the approved plan:
 * - everyone keeps STUDENT; the last active Super Admin and your own Super Admin role cannot be removed;
 * - promoting a password-only account to staff sets `mustChangePassword` and revokes its sessions;
 * - removing a staff role revokes the user's sessions (C.1).
 */
export async function changeUserRole(
  prisma: PrismaClient,
  actor: ActorContext,
  input: { targetUserId: string; role: Role; change: 'grant' | 'revoke'; reason?: string },
): Promise<{ changed: boolean }> {
  if (!authorize(actor.user, 'role.assign', { targetUserId: input.targetUserId }).ok) {
    throw new DomainError('FORBIDDEN');
  }
  if (input.change === 'revoke' && input.role === 'STUDENT')
    throw new DomainError('STUDENT_ROLE_REQUIRED');
  if (
    input.change === 'revoke' &&
    input.role === 'SUPER_ADMIN' &&
    input.targetUserId === actor.user.id
  ) {
    throw new DomainError('CANNOT_CHANGE_OWN_SUPER_ADMIN');
  }
  try {
    return await prisma.$transaction(async (tx) => {
      await lockSuperAdmins(tx);
      await lockUser(tx, input.targetUserId);
      let current: Role[];
      let next: Role[];
      let sessionsRevoked = 0;
      let mustChangePassword = false;

      if (input.change === 'grant') {
        const g = await applyRoleGrant(tx, {
          userId: input.targetUserId,
          role: input.role,
          grantedById: actor.user.id,
        });
        if (!g.changed) return { changed: false };
        current = g.rolesBefore;
        next = g.rolesAfter;
        mustChangePassword = g.mustChangePassword;
        sessionsRevoked = g.sessionsRevoked;
      } else {
        current = (
          await tx.userRole.findMany({
            where: { userId: input.targetUserId },
            select: { role: true },
          })
        ).map((r) => r.role);
        if (!current.includes(input.role)) return { changed: false };
        if (
          input.role === 'SUPER_ADMIN' &&
          (await otherActiveSuperAdmins(tx, input.targetUserId)) === 0
        ) {
          throw new DomainError('LAST_SUPER_ADMIN');
        }
        next = current.filter((r) => r !== input.role);
        await tx.userRole.delete({
          where: { userId_role: { userId: input.targetUserId, role: input.role } },
        });
        if (isStaff(current) && !isStaff(next)) {
          sessionsRevoked = (await tx.session.deleteMany({ where: { userId: input.targetUserId } }))
            .count;
        }
      }

      await writeAudit(tx, {
        actorId: actor.user.id,
        actorRole: highestRole(actor.user.roles),
        action: input.change === 'grant' ? 'role.grant' : 'role.revoke',
        entityType: 'User',
        entityId: input.targetUserId,
        before: { roles: current },
        after: {
          roles: next,
          role: input.role,
          ...(input.reason ? { reason: input.reason } : {}),
          mustChangePassword,
          sessionsRevoked,
        },
        ipHash: actor.ipHash,
      });
      return { changed: true };
    });
  } finally {
    invalidateUserCache(input.targetUserId);
  }
}
