'use client';

import { ErrorView } from '@/components/system/system-views';
import { getDict } from '@/i18n';

/** SYS-02. `error.digest` is the server-side log correlation id; the message and stack are never shown. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorView t={getDict('bn')} referenceId={error.digest} onRetry={reset} />;
}
