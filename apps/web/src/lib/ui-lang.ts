import type { Lang } from '@/i18n';

// Interface language preference (PRD C.14; UI_PAGE_INVENTORY STU-15: works for guests via device storage).
// Device-local on purpose: public pages are ISR and CDN-cached (PRD K.7), so the server never varies their HTML by
// this cookie. Public HTML is rendered in Bengali; the client switches UI labels after hydration. Question content
// keeps its own language either way.

export const UI_LANG_COOKIE = 'ui_lang';
export const UI_LANG_MAX_AGE_S = 365 * 24 * 60 * 60;

/** The preference in a `document.cookie` string; Bengali unless English was chosen. */
export function parseUiLang(cookieHeader: string | null | undefined): Lang {
  if (!cookieHeader) return 'bn';
  for (const part of cookieHeader.split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === UI_LANG_COOKIE) return v === 'en' ? 'en' : 'bn';
  }
  return 'bn';
}

export function uiLangCookie(lang: Lang): string {
  return `${UI_LANG_COOKIE}=${lang}; Path=/; Max-Age=${UI_LANG_MAX_AGE_S}; SameSite=Lax`;
}
