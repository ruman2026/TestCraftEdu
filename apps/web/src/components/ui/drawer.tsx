'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from './cn';
import { XIcon } from './icons';

/**
 * Right-hand drawer on a native `<dialog>` (same approach as `Dialog`, no Radix): focus is trapped,
 * Esc and the backdrop ask the parent to close so it can warn about unsaved changes (OV-01).
 * Mobile: full-height, full-width. Tablet and up: 480 px.
 */
export function Drawer({
  open,
  onRequestClose,
  title,
  closeLabel,
  footer,
  children,
  wide,
}: {
  open: boolean;
  onRequestClose: () => void;
  title: string;
  closeLabel: string;
  footer: ReactNode;
  children: ReactNode;
  /** 640 px on tablet and up (OV-04) instead of 480 px. */
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // Esc: let the parent decide (unsaved-change prompt)
        onRequestClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onRequestClose();
      }}
      className={cn(
        'm-0 ms-auto h-dvh max-h-none w-full max-w-none bg-surface p-0 text-ink shadow-sheet',
        wide ? 'tablet:w-[640px]' : 'tablet:w-[480px]',
      )}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b border-hairline px-5 py-3">
          <h2 id={titleId} className="min-w-0 flex-1 text-section text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onRequestClose}
            aria-label={closeLabel}
            className="tap flex size-12 items-center justify-center rounded-control text-ink-muted hover:bg-tint"
          >
            <XIcon size={20} />
          </button>
        </div>
        <div tabIndex={0} className="flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>
        <div className="flex flex-col gap-2 border-t border-hairline bg-surface px-5 py-3 tablet:flex-row tablet:justify-end">
          {footer}
        </div>
      </div>
    </dialog>
  );
}
