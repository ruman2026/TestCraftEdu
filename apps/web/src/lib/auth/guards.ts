import { headers } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { getPrisma } from '../db';
import { decideAccess, safeNextPath, pageOutcome, apiStatus, type Access } from './access';
import type { Action, Resource } from './authorize';
import { getAuth } from './instance';
import { resolveSession, type ResolvedSession } from './session';

/** The signed-in user of the current request, or null. Hits the DB-backed session every time. */
export async function currentSession(): Promise<ResolvedSession | null> {
  return resolveSession(getPrisma(), getAuth(), await headers());
}

/**
 * For server components, layouts and server actions: authorize BEFORE reading any data (PRD L.10).
 * Guests go to /login?next=..., the wrong role gets the 403 page (`forbidden()`).
 */
export async function requirePageAccess(
  action: Action,
  opts: { resource?: (userId: string) => Resource; nextPath?: string } = {},
): Promise<ResolvedSession> {
  const session = await currentSession();
  const access = decideAccess(
    session?.user ?? null,
    action,
    session ? (opts.resource?.(session.user.id) ?? {}) : {},
  );
  const outcome = pageOutcome(access);
  if (outcome === 'redirect-login')
    redirect(`/login?next=${encodeURIComponent(safeNextPath(opts.nextPath, '/'))}`);
  if (outcome === 'forbidden') forbidden();
  return session as ResolvedSession;
}

/** For route handlers: returns the session, or a ready 401/403 JSON Response. */
export async function requireApiAccess(
  action: Action,
  resource?: (userId: string) => Resource,
): Promise<{ ok: true; session: ResolvedSession } | { ok: false; response: Response }> {
  const session = await currentSession();
  const access: Access = decideAccess(
    session?.user ?? null,
    action,
    session ? (resource?.(session.user.id) ?? {}) : {},
  );
  const status = apiStatus(access);
  if (status === 200 && session) return { ok: true, session };
  return {
    ok: false,
    response: Response.json(
      { error: status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN' },
      { status, headers: { 'Cache-Control': 'no-store' } },
    ),
  };
}
