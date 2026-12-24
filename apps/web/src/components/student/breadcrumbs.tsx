import Link from 'next/link';
import type { Crumb } from '@/lib/board-nav';

/**
 * K.5 / DESIGN_SYSTEM §3.2 breadcrumbs on browse pages: one horizontally scrollable line under the top bar; a crumb
 * without `href` is the current page (not a link, `aria-current`). The same crumbs feed the BreadcrumbList JSON-LD.
 */
export function Breadcrumbs({ items, label }: { items: Crumb[]; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 tablet:mx-0 tablet:px-0">
      <ol className="flex items-center gap-1 text-caption whitespace-nowrap text-ink-muted">
        {items.map((it, i) => (
          <li key={`${i}-${it.label}`} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true">›</span>}
            {it.href === null ? (
              <span aria-current="page" className="inline-flex min-h-12 items-center text-ink">
                {it.label}
              </span>
            ) : (
              <Link
                href={it.href}
                className="inline-flex min-h-12 items-center hover:text-ink hover:underline"
              >
                {it.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
