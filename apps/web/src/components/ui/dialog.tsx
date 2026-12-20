'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/**
 * Native `<dialog>` (no Radix, founder-approved): the browser traps focus, closes on Esc and
 * returns focus to the opener. Mobile = bottom sheet (16 px top corners), tablet+ = 400 px centred
 * dialog (OV-06). One overlay at a time; a backdrop tap closes it.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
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
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // click on the backdrop, not the panel
      }}
      className="mt-auto mb-0 w-full max-w-none rounded-t-sheet rounded-b-none bg-surface p-0 text-ink shadow-sheet tablet:m-auto tablet:w-[400px] tablet:rounded-sheet"
    >
      <div className="flex flex-col gap-4 p-5">
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-pill bg-track tablet:hidden" />
        <h2 id={titleId} className="text-section text-ink">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
