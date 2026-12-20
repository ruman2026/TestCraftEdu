import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';
import { SpinnerIcon } from './icons';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

const BASE =
  'tap inline-flex min-h-12 items-center justify-center gap-2 rounded-pill px-6 text-ui select-none ' +
  'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-on-brand hover:opacity-90',
  secondary: 'border-[1.5px] border-control bg-surface text-ink hover:bg-tint',
  ghost: 'bg-transparent text-brand hover:bg-brand-tint',
  destructive: 'bg-danger text-on-brand hover:opacity-90', // always behind a confirmation (§4.2)
};

export function buttonClass(variant: ButtonVariant, fullWidth?: boolean): string {
  return cn(BASE, VARIANT[variant], fullWidth && 'w-full');
}

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  variant?: ButtonVariant;
  /** §4.1 loading: label replaced by spinner + text; width does not change; the button is disabled. */
  loading?: boolean;
  loadingLabel?: string;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  loading = false,
  loadingLabel = '',
  fullWidth,
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const off = disabled || loading;
  return (
    <button
      type={type}
      {...rest}
      disabled={off}
      aria-busy={loading || undefined}
      className={buttonClass(variant, fullWidth)}
    >
      {/* Both labels share one grid cell, so the button keeps the wider of the two. */}
      <span className="grid">
        <span className={cn('col-start-1 row-start-1', loading && 'invisible')}>{children}</span>
        {loading && (
          <span className="col-start-1 row-start-1 inline-flex items-center justify-center gap-2">
            <SpinnerIcon size={16} />
            {loadingLabel}
          </span>
        )}
      </span>
    </button>
  );
}

export function LinkButton({
  href,
  variant = 'primary',
  fullWidth,
  children,
}: {
  href: string;
  variant?: ButtonVariant;
  fullWidth?: boolean;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, fullWidth)}>
      {children}
    </Link>
  );
}
