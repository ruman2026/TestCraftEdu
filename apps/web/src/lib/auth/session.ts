import type { PrismaClient } from '@hsc/db';
import type { Auth } from './config';
import type { AuthUser } from './authorize';
import { isSessionExpired } from './policy';
import { getAuthUser } from './user-context';

export interface ResolvedSession {
  user: AuthUser;
  sessionId: string;
}

/**
 * Cookie -> session -> user for one request. Fails closed (null = guest/401) when:
 * the session is unknown, the user is missing or not ACTIVE (suspension takes effect on the very next
 * request), or a staff session is older than 12 h from sign-in (absolute, PRD C.1).
 */
export async function resolveSession(
  prisma: PrismaClient,
  auth: Auth,
  headers: Headers,
  now: Date = new Date(),
): Promise<ResolvedSession | null> {
  const s = await auth.api.getSession({ headers });
  if (!s) return null;
  const user = await getAuthUser(prisma, s.session.userId);
  if (!user || user.status !== 'ACTIVE') return null;
  if (isSessionExpired(s.session, user.roles, now)) {
    await prisma.session.deleteMany({ where: { id: s.session.id } });
    return null;
  }
  return { user, sessionId: s.session.id };
}
