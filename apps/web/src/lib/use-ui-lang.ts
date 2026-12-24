'use client';

import { useSyncExternalStore } from 'react';
import type { Lang } from '@/i18n';
import { parseUiLang, uiLangCookie } from './ui-lang';

const EVENT = 'ui-lang-change';

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

/** The device's interface language. The server render (and the first client render) is Bengali. */
export function useUiLang(): Lang {
  return useSyncExternalStore(
    subscribe,
    () => parseUiLang(document.cookie),
    () => 'bn',
  );
}

export function setUiLang(lang: Lang): void {
  document.cookie = uiLangCookie(lang);
  window.dispatchEvent(new Event(EVENT));
}
