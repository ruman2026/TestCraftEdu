import 'katex/dist/katex-swap.min.css';
import { cn } from '@/components/ui/cn';

/**
 * Trusted, pre-rendered HTML (sanitised by content-format at import time; QuestionVersion HTML is immutable).
 * Display math and tables become keyboard-scrollable regions (DESIGN_SYSTEM §2.6). The tokens replaced below
 * are the exact strings the renderer emits, so this is a fixed-string swap, not HTML parsing.
 */
export interface RichLabels {
  scrollMath: string;
  scrollTable: string;
}

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** Inline formulas whose TeX source is at least this long can be wider than a 360 px line. */
export const LONG_INLINE_TEX = 30;
const TEX = /<annotation encoding="application\/x-tex">([^<]*)<\/annotation>/g;
// a paragraph, or a list item without nested lists, whose content has no display math (that scrolls on its own)
const BLOCK = /<(p|li)>((?:(?!<(?:p|li|ol|ul)[ >])[\s\S])*?)<\/\1>/g;

function markLongInlineMath(html: string, label: string): string {
  return html.replace(BLOCK, (whole, tag: string, inner: string) => {
    if (inner.includes('katex-display')) return whole;
    const long = [...inner.matchAll(TEX)].some((m) => (m[1] ?? '').length >= LONG_INLINE_TEX);
    if (!long) return whole;
    const attrs = `class="math-scroll" role="region" tabindex="0" aria-label="${esc(label)}"`;
    // role=region on <li> would break the list; wrap its content instead
    return tag === 'p' ? `<p ${attrs}>${inner}</p>` : `<li><div ${attrs}>${inner}</div></li>`;
  });
}

export function decorateRich(html: string, labels: RichLabels): string {
  return markLongInlineMath(html, labels.scrollMath)
    .replaceAll(
      '<span class="katex-display">',
      `<span class="katex-display" role="region" tabindex="0" aria-label="${esc(labels.scrollMath)}">`,
    )
    .replaceAll(
      '<table>',
      `<div class="table-scroll" role="region" tabindex="0" aria-label="${esc(labels.scrollTable)}"><table>`,
    )
    .replaceAll('</table>', '</table></div>');
}

export function Rich({
  html,
  labels,
  className,
}: {
  html: string;
  labels: RichLabels;
  className?: string;
}) {
  return (
    <div
      className={cn('rich', className)}
      dangerouslySetInnerHTML={{ __html: decorateRich(html, labels) }}
    />
  );
}
