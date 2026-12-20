/** Same shape the database enforces (subject_slug_format etc. in 0003_academic). */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const CODE_PATTERN = /^[A-Z0-9_]{2,24}$/;

/** URL slug from the English name: lower-case ASCII words joined by single hyphens. '' when nothing usable remains. */
export function slugify(nameEn: string): string {
  return nameEn
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const isValidSlug = (s: string): boolean => SLUG_PATTERN.test(s);
export const isValidCode = (s: string): boolean => CODE_PATTERN.test(s);
