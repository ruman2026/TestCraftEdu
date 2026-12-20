'use client';

import { useId, useState, type InputHTMLAttributes } from 'react';
import { cn } from './cn';
import { AlertTriangleIcon, EyeIcon, EyeOffIcon } from './icons';

interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'className' | 'id' | 'aria-invalid' | 'aria-describedby'
> {
  label: string;
  helper?: string;
  /** Plain-language error: shown with an icon AND text, never colour alone (§2.3, K.9). */
  error?: string;
  /** Password fields only: accessible names for the show/hide toggle. */
  showLabel?: string;
  hideLabel?: string;
}

/** §4.2 text input: 48 px, label above (never placeholder-only), helper/error below. */
export function TextField({
  label,
  helper,
  error,
  type = 'text',
  showLabel,
  hideLabel,
  ...rest
}: TextFieldProps) {
  const id = useId();
  const helperId = `${id}-h`;
  const errorId = `${id}-e`;
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';
  const described =
    [helper ? helperId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-ui text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          className={cn(
            'h-12 w-full rounded-control border-[1.5px] bg-surface px-3 text-ui text-ink',
            'placeholder:text-ink-subtle disabled:cursor-not-allowed disabled:opacity-50',
            error ? 'border-danger-ui' : 'border-control',
            isPassword && 'pe-12',
          )}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-pressed={revealed}
            aria-label={revealed ? hideLabel : showLabel}
            className="tap absolute inset-y-0 end-0 flex w-12 items-center justify-center rounded-control text-ink-muted hover:bg-tint"
          >
            {revealed ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {helper && (
        <p id={helperId} className="text-caption text-ink-muted">
          {helper}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-start gap-1 text-caption text-danger-text">
          <AlertTriangleIcon size={16} className="mt-[3px] shrink-0 text-danger-ui" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
