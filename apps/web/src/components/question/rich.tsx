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

export function decorateRich(html: string, labels: RichLabels): string {
  return html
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
