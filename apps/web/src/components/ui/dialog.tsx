'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { shouldNotifyClose } from './dialog-close';
import { cn } from './cn';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** 480 px on tablet and up (OV-02) instead of the 400 px default (OV-06). */
  wide?: boolean;
  /** 640 px on tablet and up (OV-05); tall content scrolls inside the sheet. */
  xwide?: boolean;
  /** `false` = no backdrop tap or Esc close: a decision sheet that must be answered (OV-17 device switch). */
  dismissible?: boolean;
}

/**
 * Native `<dialog>` (no Radix, founder-approved): the browser traps focus, closes on Esc and
 * returns focus to the opener. Mobile = bottom sheet (16 px top corners), tablet+ = 400 px centred
 * dialog (OV-06). One overlay at a time; a backdrop tap closes it.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide,
  xwide,
  dismissible = true,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // The latest `open` prop, readable from the native close event, which fires after the render that closed the dialog.
  const openRef = useRef(open);
  openRef.current = open;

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
      // A close the parent asked for (open=false) must not call back: when one sheet hands over to another in the same
      // update (OV-15 -> OV-16), this late event would otherwise reset the state and close the sheet that just opened.
      onClose={() => {
        if (shouldNotifyClose(openRef.current)) onClose();
      }}
      onCancel={(e) => {
        if (!dismissible) e.preventDefault(); // Esc
      }}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose(); // click on the backdrop, not the panel
      }}
      className={cn(
        'mt-auto mb-0 w-full max-w-none rounded-t-sheet rounded-b-none bg-surface p-0 text-ink shadow-sheet tablet:m-auto tablet:rounded-sheet',
        xwide ? 'tablet:w-[640px]' : wide ? 'tablet:w-[480px]' : 'tablet:w-[400px]',
      )}
    >
      <div className="flex max-h-[92dvh] flex-col gap-4 overflow-y-auto p-5">
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-pill bg-track tablet:hidden" />
        <h2 id={titleId} className="text-section text-ink">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
