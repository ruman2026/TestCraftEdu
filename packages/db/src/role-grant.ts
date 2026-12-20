import { isStaff } from './roles';
import type { Prisma, Role } from './generated/prisma/client';

export interface RoleGrantResult {
  changed: boolean;
  rolesBefore: Role[];
  rolesAfter: Role[];
  /** True when a password-only account was promoted to staff (PRD C.1: staff need 12+ characters). */
  mustChangePassword: boolean;
  sessionsRevoked: number;
}

/**
 * The one implementation of "grant a role", shared by the in-app `changeUserRole` and the bootstrap
 * script so their rules cannot drift. Runs inside the caller's transaction, which must already hold
 * the user row lock. Promoting a password-only account to a staff role sets `mustChangePassword`
 * and revokes its sessions; a Google-linked account is not affected (approved plan, C.1).
 */
export async function applyRoleGrant(
  tx: Prisma.TransactionClient,
  input: { userId: string; role: Role; grantedById: string | null },
): Promise<RoleGrantResult> {
  const rolesBefore = (
    await tx.userRole.findMany({ where: { userId: input.userId }, select: { role: true } })
  ).map((r) => r.role);
  if (rolesBefore.includes(input.role)) {
    return {
      changed: false,
      rolesBefore,
      rolesAfter: rolesBefore,
      mustChangePassword: false,
      sessionsRevoked: 0,
    };
  }
  const rolesAfter = [...rolesBefore, input.role];
  await tx.userRole.create({
    data: { userId: input.userId, role: input.role, grantedById: input.grantedById },
  });

  let mustChangePassword = false;
  let sessionsRevoked = 0;
  if (!isStaff(rolesBefore) && isStaff(rolesAfter)) {
    const accounts = await tx.account.findMany({
      where: { userId: input.userId },
      select: { providerId: true, password: true },
    });
    const hasPassword = accounts.some((a) => a.providerId === 'credential' && a.password);
    const hasGoogle = accounts.some((a) => a.providerId === 'google');
    if (hasPassword && !hasGoogle) {
      mustChangePassword = true;
      await tx.user.update({ where: { id: input.userId }, data: { mustChangePassword: true } });
      sessionsRevoked = (await tx.session.deleteMany({ where: { userId: input.userId } })).count;
    }
  }
  return { changed: true, rolesBefore, rolesAfter, mustChangePassword, sessionsRevoked };
}
