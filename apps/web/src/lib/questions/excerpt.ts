const EXCERPT_MAX = 200;

/**
 * Plain text from a stem's markdown source: formulas and images become "…", markdown markers drop out. Used by the
 * admin list rows and by public page descriptions (OpenGraph ≤ 160 characters, PRD K.7). Never HTML.
 */
export function stemExcerpt(source: string, max: number = EXCERPT_MAX): string {
  const flat = source
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' … ')
    .replace(/\$\$[\s\S]*?\$\$|\$[^$]*\$/g, ' … ')
    .replace(/[*_|>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
