'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ClockIcon } from '@/components/ui/icons';
import { recentHref, recentLabel, type RecentPaper } from '@/lib/recent-papers';
import { useRecentPapers } from '@/lib/use-recent-papers';
import { useStudent } from './student-context';

// DESIGN_SYSTEM §4.4.7 step 1: pill chips (§4.2 filter chip look, 48 px tap target around a 36 px pill), one row
// that scrolls sideways on a phone or a wrapped grid, and the device-local recent papers (K.5) with a clock icon.

export function BoardChip({
  href,
  icon,
  children,
}: {
  href: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="tap group inline-flex min-h-12 items-center">
      <span className="inline-flex items-center gap-1.5 rounded-pill border-[1.5px] border-control bg-surface px-4 py-1.5 text-ui whitespace-nowrap text-ink group-hover:bg-tint">
        {icon}
        {children}
      </span>
    </Link>
  );
}

/** One row of chips that scrolls sideways on a phone and wraps from tablet up; `wrap` wraps at every width. */
export function chipListClass(wrap = false): string {
  return wrap
    ? 'flex flex-wrap gap-x-2'
    : '-mx-4 flex gap-2 overflow-x-auto px-4 tablet:mx-0 tablet:flex-wrap tablet:overflow-visible tablet:px-0';
}

/**
 * "সম্প্রতি দেখা": the last board papers opened on this device, one tap back to each (the 1-tap repeat path, K.5).
 * Nothing renders until there is something to show. `preview` fixes the list (gallery and tests, no storage).
 */
export function RecentPapers({ preview }: { preview?: RecentPaper[] }) {
  const { lang, c } = useStudent();
  const stored = useRecentPapers();
  const items = preview ?? stored;
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby="recent-papers"
      className="flex flex-col gap-2"
      data-testid="recent-papers"
    >
      <h2 id="recent-papers" className="text-section text-ink">
        {c.student.board.recentTitle}
      </h2>
      <ul className={chipListClass()}>
        {items.map((p) => (
          <li key={recentHref(p)} className="shrink-0">
            <BoardChip href={recentHref(p)} icon={<ClockIcon size={16} />}>
              {recentLabel(p, c.student, lang)}
            </BoardChip>
          </li>
        ))}
      </ul>
    </section>
  );
}
