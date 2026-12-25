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
