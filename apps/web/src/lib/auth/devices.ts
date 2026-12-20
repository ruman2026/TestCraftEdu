import type { PrismaClient } from '@hsc/db';
import {
  deviceSessionListSchema,
  toDeviceSessionDTO,
  type DeviceSessionDTO,
} from '@/dto/student/device-session';
import { authorize, type AuthUser } from './authorize';
import { DomainError } from './errors';
import { parseUserAgent } from './user-agent';

/** AUTH-06: list the caller's own active sessions. Explicit select: the token is never read. */
export async function listOwnSessions(
  prisma: PrismaClient,
  user: AuthUser,
  currentSessionId: string,
  now: Date = new Date(),
): Promise<DeviceSessionDTO[]> {
  if (!authorize(user, 'session.manage', { ownerId: user.id }).ok)
    throw new DomainError('FORBIDDEN');
  const rows = await prisma.session.findMany({
    where: { userId: user.id, expiresAt: { gt: now } },
    select: { id: true, userAgent: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });
  return deviceSessionListSchema.parse(
    rows.map((r) => toDeviceSessionDTO(r, parseUserAgent(r.userAgent), currentSessionId)),
  );
}

/**
 * AUTH-06 / OV-06: end one of the caller's sessions. Ownership is enforced in the WHERE clause, so a
 * foreign or unknown id deletes nothing and is reported as NOT_FOUND (no existence oracle).
 */
export async function revokeOwnSession(
  prisma: PrismaClient,
  user: AuthUser,
  sessionId: string,
): Promise<void> {
  if (!authorize(user, 'session.manage', { ownerId: user.id }).ok)
    throw new DomainError('FORBIDDEN');
  const { count } = await prisma.session.deleteMany({ where: { id: sessionId, userId: user.id } });
  if (count === 0) throw new DomainError('NOT_FOUND');
}
