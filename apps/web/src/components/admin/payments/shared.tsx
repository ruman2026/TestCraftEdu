'use client';

import { useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/components/ui/cn';
import { AlertTriangleIcon } from '@/components/ui/icons';
import type { Dict } from '@/i18n';

// Pieces shared by ADM-15..ADM-19 and their overlays (P2-S8b). Callbacks are always optional on the views so the preview
// gallery can render them without a server; a view with no callback disables its submit control.

export type CommandResponse =
  { ok: true } | { ok: false; code: string; heldPaymentId?: string | null };

/** The plain-Bengali sentence for a failed command; an unknown code falls back to the generic one. */
export function commandError(t: Dict, code: string): string {
  const e: Record<string, string> = t.adminPayments.errors;
  return e[code] ?? t.adminPayments.errors.failed;
}

/** Multi-line note with a visible label and an icon + text error (never colour alone, §2.3). */
export function NoteField({
  label,
  helper,
  error,
  ...rest
}: {
  label: string;
  helper?: string;
  error?: string | undefined;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'id' | 'aria-invalid'>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-ui text-ink">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={500}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-e` : helper ? `${id}-h` : undefined}
        className={cn(
          'w-full rounded-control border-[1.5px] bg-surface px-3 py-2 text-ui text-ink disabled:opacity-50',
          error ? 'border-danger-ui' : 'border-control',
        )}
        {...rest}
      />
      {helper && !error && (
        <p id={`${id}-h`} className="text-caption text-ink-muted">
          {helper}
        </p>
      )}
      {error && (
        <p id={`${id}-e`} className="flex items-start gap-1 text-caption text-danger-text">
          <AlertTriangleIcon size={16} className="mt-[3px] shrink-0 text-danger-ui" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

/** ৳ amount in Bengali digits. */
export function taka(t: Dict, n: number): string {
  return t.adminPayments.list.taka.replace(
    '{n}',
    new Intl.NumberFormat('bn-BD', { useGrouping: false }).format(n),
  );
}
