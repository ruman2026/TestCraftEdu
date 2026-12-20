'use client';

import { useFormStatus } from 'react-dom';
import { Button, type ButtonVariant } from './button';

/**
 * Submit button for server-action forms: shows its own loading state while the form's request runs
 * (§4.1). `forcePending` lets the preview gallery show the loading state without a request.
 */
export function SubmitButton({
  children,
  loadingLabel,
  variant = 'primary',
  disabled,
  forcePending,
  fullWidth = true,
}: {
  children: React.ReactNode;
  loadingLabel: string;
  variant?: ButtonVariant;
  disabled?: boolean;
  forcePending?: boolean;
  fullWidth?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      fullWidth={fullWidth}
      loading={pending || !!forcePending}
      loadingLabel={loadingLabel}
      disabled={disabled}
    >
      {children}
    </Button>
  );
}
