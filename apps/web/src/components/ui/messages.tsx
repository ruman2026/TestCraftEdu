import type { ReactNode } from 'react';

/** §4.2 empty state: one honest line and at most one action, no illustration (keeps the bundle small). */
export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 py-6">
      <p className="text-ui text-ink-muted">{message}</p>
      {action}
    </div>
  );
}

/** §4.2 error state: plain Bengali, a retry, and a small reference id. No codes, no stack traces. */
export function ErrorState({
  message,
  referenceLabel,
  referenceId,
  action,
}: {
  message: string;
  referenceLabel: string;
  referenceId?: string;
  action?: ReactNode;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 py-6">
      <p className="text-section text-ink">{message}</p>
      {action}
      {referenceId && (
        <p className="text-caption text-ink-subtle">
          {referenceLabel}: <span className="num">{referenceId}</span>
        </p>
      )}
    </div>
  );
}
