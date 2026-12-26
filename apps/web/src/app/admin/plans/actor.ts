import type { ActorContext } from '@/lib/auth/actions';
import type { AuthUser } from '@/lib/auth/authorize';

/** A read-only page has no audit entry to write, so no IP hash is needed. */
export const actionlessActor = (user: AuthUser): ActorContext => ({ user, ipHash: null });
