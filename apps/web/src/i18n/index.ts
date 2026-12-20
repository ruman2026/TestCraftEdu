import { bn } from './bn';
import { en, type Dict } from './en';

export type Lang = 'bn' | 'en';
export type { Dict };

/** The Bengali dictionary satisfies Dict structurally (literal strings are strings). */
const dictionaries: Record<Lang, Dict> = { bn, en };

export function getDict(lang: Lang): Dict {
  return dictionaries[lang];
}

/** `{name}` placeholders, e.g. fmt(t.devices.browserOs, { browser: 'Chrome', os: 'Android' }). */
export function fmt(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '');
}

/** "২ দিন আগে" / "2 days ago": Intl, Asia/Dhaka irrelevant for a relative span. */
export function formatRelative(from: Date, now: Date, lang: Lang): string {
  const rtf = new Intl.RelativeTimeFormat(lang === 'bn' ? 'bn' : 'en', { numeric: 'always' });
  const sec = Math.round((from.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(sec);
  if (abs < 60) return rtf.format(Math.round(sec / 1), 'second');
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour');
  return rtf.format(Math.round(sec / 86400), 'day');
}

/** Whole numbers in Bengali digits (০-৯) for the Bengali UI, Latin digits for English (PRD C.14). */
export function formatCount(n: number, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', { useGrouping: false }).format(n);
}
