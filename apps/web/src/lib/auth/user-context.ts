import type { PrismaClient, Role } from '@hsc/db';
import { LruTtlCache } from '../lru';
import { invalidatePlanCache } from '../plans/effective';
import type { AuthUser } from './authorize';

/** PRD I.6: 60 s TTL, LRU max 5,000 users. The database stays the authority for every write. */
export const USER_CACHE_TTL_MS = 60_000;
export const USER_CACHE_MAX = 5_000;

const cache = new LruTtlCache<AuthUser>(USER_CACHE_MAX, USER_CACHE_TTL_MS);

/** Explicit select: only what authorization needs. Never returns a Prisma model. */
export async function loadAuthUser(
  prisma: Pick<PrismaClient, 'user'>,
  userId: string,
): Promise<AuthUser | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      status: true,
      emailVerified: true,
      roles: { select: { role: true } },
      editorSubjects: { select: { subjectId: true } },
    },
  });
  if (!u) return null;
  return {
    id: u.id,
    status: u.status,
    emailVerified: u.emailVerified,
    roles: u.roles.map((r: { role: Role }) => r.role),
    editorSubjectIds: u.editorSubjects.map((e: { subjectId: string }) => e.subjectId),
  };
}

export async function getAuthUser(prisma: PrismaClient, userId: string): Promise<AuthUser | null> {
  const hit = cache.get(userId);
  if (hit) return hit;
  const fresh = await loadAuthUser(prisma, userId);
  if (fresh) cache.set(userId, fresh);
  return fresh;
}

/**
 * PRD I.6: called unconditionally after the committing transaction of approvePayment,
 * reversePayment, grantEntitlement, revokeEntitlement, suspendUser and changeUserRole.
 * One helper clears both the auth cache and the effective-plan cache (PRD I.6). `suspendUser` and `changeUserRole`
 * call it now; the payment and entitlement actions call it from P2-S8b.
 */
export function invalidateUserCache(userId: string): void {
  cache.delete(userId);
  invalidatePlanCache(userId);
}
