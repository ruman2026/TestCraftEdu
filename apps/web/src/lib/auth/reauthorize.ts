import type { PrismaClient } from '@hsc/db';
import { authorize, type Action, type AuthUser, type Resource } from './authorize';
import { DomainError } from './errors';
import { loadAuthUser } from './user-context';

/**
 * PRD I.6: "payment, quota, exam-start and admin actions re-read entitlements and roles inside their own transactions
 * rather than trusting the cache". The actor on a request comes from the 60 s cache; a role revoked a moment ago must
 * not still authorize a write. Call this with the transaction client at the top of every admin write; it returns the
 * fresh user (use its roles for the audit row) or throws FORBIDDEN.
 */
export async function reauthorize(
  tx: Pick<PrismaClient, 'user'>,
  actorId: string,
  action: Action,
  resource: Resource = {},
): Promise<AuthUser> {
  const fresh = await loadAuthUser(tx, actorId);
  if (!fresh || !authorize(fresh, action, resource).ok) throw new DomainError('FORBIDDEN');
  return fresh;
}
