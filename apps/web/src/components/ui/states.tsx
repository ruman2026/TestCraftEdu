'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { cn } from './cn';

/** §4.2 skeleton block: `tint`, no shimmer (cheaper on budget phones, and nothing to switch off for reduced motion). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('rounded-control bg-tint', className)} />;
}

/**
 * K.8: a skeleton appears only after 300 ms, so fast loads never flash one. `delayMs={0}` is for the
 * preview gallery, which must show the loading state on demand.
 */
export function DelayedSkeleton({
  label,
  children,
  delayMs = 300,
}: {
  label: string;
  children: ReactNode;
  delayMs?: number;
}) {
  const [show, setShow] = useState(delayMs === 0);
  useEffect(() => {
    if (delayMs === 0) return;
    const id = setTimeout(() => setShow(true), delayMs);
    return () => clearTimeout(id);
  }, [delayMs]);
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {show ? children : null}
    </div>
  );
}
