import { writeAudit, type PrismaClient } from '@hsc/db';
import { settingsInputSchema, type SettingsInput } from '@/dto/student/personal';
import { authorize, type AuthUser } from '../auth/authorize';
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
 * OV-20: record the request and revoke every session, in one transaction. The earliest request time is kept if the
 * student asks twice. This does NOT block sign-in and does NOT anonymise anything yet: the 30-day removal job (C.1)
 * is a later slice; this only records the request so that job (and support) can act on it.
 */
export async function requestAccountDeletion(
  prisma: PrismaClient,
  user: AuthUser | null,
  now: Date = new Date(),
): Promise<DeletionOutcome> {
  const no = denied(user);
  if (no || !user) return no ?? { status: 401, code: 'LOGIN_REQUIRED' };
  const sessionsRevoked = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "User" SET "deleteRequestedAt" = COALESCE("deleteRequestedAt", ${now}), "updatedAt" = ${now}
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
  return { status: 200, sessionsRevoked };
}
