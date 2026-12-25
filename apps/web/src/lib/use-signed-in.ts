'use client';

import { useEffect, useState } from 'react';

/** Better Auth's session endpoint; only "is there a user" is read from it. */
const SESSION_URL = '/api/auth/get-session';

/**
 * Signed-in state after hydration, for ISR pages whose HTML is the same for everyone (PRD K.7: personal state loads
 * client-side). `null` until known; offline or failed stays `false` (the guest view). `fixed` skips the network
 * (preview gallery and tests).
 */
export function useSignedIn(fixed?: boolean): boolean | null {
  const [signedIn, setSignedIn] = useState<boolean | null>(fixed ?? null);
  useEffect(() => {
    if (fixed !== undefined) return;
    let live = true;
    fetch(SESSION_URL, { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<unknown>) : null))
      .then((j) => {
        if (!live) return;
        const user =
          j && typeof j === 'object' && 'user' in j ? (j as { user: unknown }).user : null;
        setSignedIn(Boolean(user));
      })
      .catch(() => {
        if (live) setSignedIn(false);
      });
    return () => {
      live = false;
    };
  }, [fixed]);
  return signedIn;
}
