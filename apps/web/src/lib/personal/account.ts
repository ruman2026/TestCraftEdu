import { writeAudit, type PrismaClient } from '@hsc/db';
import { settingsInputSchema, type SettingsInput } from '@/dto/student/personal';
import { authorize, type AuthUser } from '../auth/authorize';
import { invalidateUserCache } from '../auth/user-context';
import { dhakaDay } from '../reveal/guest-limits';

// Settings (STU-15, PRD C.14) and the account-deletion request (OV-20, PRD C.1). Both act only on the signed-in
// student's own row (`account.manage` with the owner check), and the id always comes from the session, never from the
// request.

export type SettingsOutcome =
  | { status: 200 }
  | { status: 400; code: 'INVALID' }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

const denied = (user: AuthUser | null) => {
  const d = authorize(user, 'account.manage', { ownerId: user?.id });
  if (d.ok) return null;
  return d.reason === 'unauthenticated'
    ? ({ status: 401, code: 'LOGIN_REQUIRED' } as const)
    : ({ status: 403, code: 'FORBIDDEN' } as const);
};

/**
 * Save display name, HSC year, daily goal and interface language. A changed goal re-evaluates TODAY's `goalMet` in the
 * same transaction (answers already given count toward a lower goal; a day that was met stays met after a raise).
 */
export async function updateSettings(
  prisma: PrismaClient,
  user: AuthUser | null,
  raw: unknown,
  now: Date = new Date(),
): Promise<SettingsOutcome> {
  const no = denied(user);
  if (no || !user) return no ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const parsed = settingsInputSchema.safeParse(raw);
  if (!parsed.success) return { status: 400, code: 'INVALID' };
  const s: SettingsInput = parsed.data;
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        displayName: s.displayName,
        hscYear: s.hscYear,
        dailyGoal: s.dailyGoal,
        uiLanguage: s.uiLanguage,
      },
    });
    await tx.$executeRaw`
      UPDATE "DailyActivity" SET "goalMet" = "goalMet" OR "answered" >= ${s.dailyGoal}
      WHERE "userId" = ${user.id}::uuid AND "day" = ${dhakaDay(now)}::date`;
  });
  return { status: 200 };
}

export type DeletionOutcome =
  | { status: 200; sessionsRevoked: number }
  | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

/**
 * OV-20 + PRD C.1: record the request, mark the account `DELETED` and revoke every session, in one transaction. A
 * `DELETED` account cannot sign in (the sign-in guard refuses every non-ACTIVE status with the same neutral message as a
 * suspension, and `authorize` denies it), so the 30 days are a grace period for support only. The earliest request time is
 * kept if the student asks twice. The nightly worker job anonymises the personal data once `deleteRequestedAt` is 30 days
 * old (apps/worker/src/accounts/anonymize.ts). A Super Admin cannot delete their own account here (same protection as
 * suspension): the role has to be removed first, so the platform is never left without one.
 */
export async function requestAccountDeletion(
  prisma: PrismaClient,
  user: AuthUser | null,
  now: Date = new Date(),
): Promise<DeletionOutcome> {
  const no = denied(user);
  if (no || !user) return no ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const sessionsRevoked = await prisma.$transaction(async (tx) => {
    const roles = await tx.userRole.findMany({
      where: { userId: user.id },
      select: { role: true },
    });
    if (roles.some((r) => r.role === 'SUPER_ADMIN')) return null;
    await tx.$executeRaw`
      UPDATE "User" SET "status" = 'DELETED', "deleteRequestedAt" = COALESCE("deleteRequestedAt", ${now}),
        "updatedAt" = ${now}
      WHERE id = ${user.id}::uuid`;
    const r = await tx.session.deleteMany({ where: { userId: user.id } });
    await writeAudit(tx, {
      actorId: user.id,
      actorRole: user.roles[0] ?? 'STUDENT',
      action: 'account.delete_requested',
      entityType: 'User',
      entityId: user.id,
    });
    return r.count;
  });
  if (sessionsRevoked === null) return { status: 403, code: 'FORBIDDEN' };
  invalidateUserCache(user.id); // after the commit, unconditionally (I.6): no cached ACTIVE view of this account
  return { status: 200, sessionsRevoked };
}
