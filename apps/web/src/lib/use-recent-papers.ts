'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { RECENT_KEY, parseRecent, type RecentPaper } from './recent-papers';

const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb);
  return () => window.removeEventListener('storage', cb);
};

const snapshot = (): string | null => {
  try {
    return window.localStorage.getItem(RECENT_KEY);
  } catch {
    return null; // storage disabled (private mode): nothing remembered
  }
};

/**
 * The device's recent board papers (K.5). The server render and the first client render see none (no hydration
 * mismatch, nothing personal in ISR HTML); the chips appear right after hydration.
 */
export function useRecentPapers(): RecentPaper[] {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  return useMemo(() => parseRecent(raw), [raw]);
}
