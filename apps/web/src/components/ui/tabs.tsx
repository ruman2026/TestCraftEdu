'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from './cn';

/** §4.2 underline tab look, shared by these panel tabs and route-link tabs (a `<nav>` of links, e.g. MCQ / CQ). */
export const tabClass = (on: boolean) =>
  cn(
    '-mb-px inline-flex min-h-12 shrink-0 items-center border-b-2 px-3 text-ui whitespace-nowrap',
    on ? 'border-brand text-ink' : 'border-transparent text-ink-muted hover:text-ink',
  );

export interface TabItem {
  id: string;
  title: string;
  panel: ReactNode;
}

/**
 * §4.2 tabs: underline style (active = 2 px brand underline + ink label, inactive ink-muted), scrollable on
 * mobile. WAI-ARIA tabs pattern: one tab stop, arrow keys / Home / End move between tabs.
 */
export function Tabs({
  label,
  items,
  initialId,
}: {
  label: string;
  items: TabItem[];
  /** The tab shown first (default: the first one). The preview gallery uses it to show a given tab. */
  initialId?: string;
}) {
  const base = useId();
  const [current, setCurrent] = useState(initialId ?? items[0]?.id ?? '');
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const active = items.find((i) => i.id === current) ?? items[0];
  if (!active) return null;

  const move = (e: KeyboardEvent, idx: number) => {
    const last = items.length - 1;
    const next =
      e.key === 'ArrowRight'
        ? idx === last
          ? 0
          : idx + 1
        : e.key === 'ArrowLeft'
          ? idx === 0
            ? last
            : idx - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    const it = items[next];
    if (!it) return;
    setCurrent(it.id);
    refs.current[it.id]?.focus();
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={label}
        className="flex gap-1 overflow-x-auto border-b border-hairline"
      >
        {items.map((it, idx) => {
          const on = it.id === active.id;
          return (
            <button
              key={it.id}
              ref={(el) => {
                refs.current[it.id] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${it.id}`}
              aria-selected={on}
              aria-controls={`${base}-panel-${it.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setCurrent(it.id)}
              onKeyDown={(e) => move(e, idx)}
              className={tabClass(on)}
            >
              {it.title}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${base}-panel-${active.id}`}
        aria-labelledby={`${base}-tab-${active.id}`}
        tabIndex={0}
      >
        {active.panel}
      </div>
    </div>
  );
}
