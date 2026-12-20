import { authorize, type Action, type AuthUser, type Resource } from './authorize';

export type Access =
  | { kind: 'ok'; user: AuthUser | null }
  | { kind: 'unauthenticated' }
  | { kind: 'forbidden'; user: AuthUser };

/** Pure mapping from an authorization decision to what a route must do (PRD L.10). */
export function decideAccess(
  user: AuthUser | null,
  action: Action,
  resource: Resource = {},
): Access {
  const d = authorize(user, action, resource);
  if (d.ok) return { kind: 'ok', user };
  if (d.reason === 'unauthenticated' || user === null) return { kind: 'unauthenticated' };
  return { kind: 'forbidden', user };
}

/** API routes: 401 for guests (and suspended users), 403 for the wrong role or owner. */
export function apiStatus(a: Access): 200 | 401 | 403 {
  return a.kind === 'ok' ? 200 : a.kind === 'unauthenticated' ? 401 : 403;
}

/** Pages: guests are sent to sign in (UI_PAGE_INVENTORY ADM-01), the wrong role gets the 403 page. */
export function pageOutcome(a: Access): 'render' | 'redirect-login' | 'forbidden' {
  return a.kind === 'ok' ? 'render' : a.kind === 'unauthenticated' ? 'redirect-login' : 'forbidden';
}

/** Only same-origin relative paths may be used as a post-login destination (open-redirect guard). */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return fallback;
  // No control characters (header injection) and no backslashes (some browsers treat them as '/').
  for (const ch of next) if (ch.charCodeAt(0) < 0x20 || ch === '\\') return fallback;
  return next;
}
