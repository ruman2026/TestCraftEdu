'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { RECENT_SEARCH_EVENT, RECENT_SEARCH_KEY, parseRecentSearches } from './recent-searches';

const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb);
  window.addEventListener(RECENT_SEARCH_EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(RECENT_SEARCH_EVENT, cb);
  };
};

const snapshot = (): string | null => {
  try {
    return window.localStorage.getItem(RECENT_SEARCH_KEY);
  } catch {
    return null;
  }
};

/** This device's recent searches (OV-07). Server render and first client render see none (no hydration mismatch). */
export function useRecentSearches(): string[] {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  return useMemo(() => parseRecentSearches(raw), [raw]);
}
