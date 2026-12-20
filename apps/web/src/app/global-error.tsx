'use client';

import { ErrorView } from '@/components/system/system-views';
import { getDict } from '@/i18n';

// Replaces the root layout, so it must render <html>/<body>. Fonts fall back to system Bengali here.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="bn">
      <body>
        <ErrorView t={getDict('bn')} referenceId={error.digest} onRetry={reset} />
      </body>
    </html>
  );
}
