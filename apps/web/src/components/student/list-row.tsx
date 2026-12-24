import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronRightIcon } from '@/components/ui/icons';

type RowIcon = (p: { size?: number }) => ReactNode;

/**
 * A browse list row (DESIGN_SYSTEM §1.3: hairline dividers between rows, no cards): optional icon, title, one hint
 * line, chevron. Without `href` it is a plain row for something that exists but cannot be opened yet (PUB-05
 * "এখনো যোগ হয়নি": honest, not hidden). Use inside a `<ul>` with `divide-y divide-hairline`.
 */
export function ListRow({
  href,
  Icon,
  title,
  hint,
}: {
  href: string | null;
  Icon?: RowIcon;
  title: string;
  hint?: string;
}) {
  const body = (
    <>
      {Icon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-brand-tint text-brand">
          <Icon size={22} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={href ? 'text-ui text-ink' : 'text-ui text-ink-muted'}>{title}</span>
        {hint && <span className="text-caption text-ink-muted">{hint}</span>}
      </span>
      {href && <ChevronRightIcon size={20} className="shrink-0 text-ink-subtle" />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="tap flex min-h-16 items-center gap-4 py-3 hover:bg-tint">
          {body}
        </Link>
      ) : (
        <div className="flex min-h-16 items-center gap-4 py-3">{body}</div>
      )}
    </li>
  );
}

export const LIST_CLASS = 'flex flex-col divide-y divide-hairline border-y border-hairline';
