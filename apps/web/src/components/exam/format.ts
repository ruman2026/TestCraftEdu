import { fmt, type Lang } from '@/i18n';

/** Marks such as 21.5 in Bengali or Latin digits; up to two decimals (negative marks come in quarters). */
export function numText(n: number, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    useGrouping: false,
    maximumFractionDigits: 2,
  }).format(n);
}

export function scoreText(template: string, score: number, max: number, lang: Lang): string {
  return fmt(template, { score: numText(score, lang), max: numText(max, lang) });
}

/** "শুক্র, রাত ৯:০০" style instant in Asia/Dhaka (all exam windows and release times are shown in Dhaka time). */
export function whenText(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    timeZone: 'Asia/Dhaka',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** The schedule line of a model test; open-ended windows say so instead of guessing. */
export function windowText(
  from: string | null,
  to: string | null,
  lang: Lang,
  copy: { range: string; from: string; until: string; anytime: string },
): string {
  if (from && to) return fmt(copy.range, { from: whenText(from, lang), to: whenText(to, lang) });
  if (from) return fmt(copy.from, { from: whenText(from, lang) });
  if (to) return fmt(copy.until, { to: whenText(to, lang) });
  return copy.anytime;
}
