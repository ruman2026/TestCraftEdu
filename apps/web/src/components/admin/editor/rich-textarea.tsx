'use client';

import { useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/components/ui/cn';
import { AlertTriangleIcon } from '@/components/ui/icons';

/** A multi-line input for question text (plain text with `$…$` formulas and `\ce{…}` chemistry; see the preview). */
export function RichTextarea({
  label,
  error,
  helper,
  hideLabel,
  lang,
  ...rest
}: {
  label: string;
  error?: string | undefined;
  helper?: string;
  hideLabel?: boolean;
  lang?: 'bn' | 'en';
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'id' | 'lang'>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-ui text-ink'}>
        {label}
      </label>
      <textarea
        id={id}
        lang={lang}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-e` : helper ? `${id}-h` : undefined}
        className={cn(
          'min-h-12 w-full resize-y rounded-control border-[1.5px] bg-surface px-3 py-2 text-ui text-ink disabled:opacity-50',
          error ? 'border-danger-ui' : 'border-control',
        )}
        {...rest}
      />
      {error ? (
        <p id={`${id}-e`} className="flex items-start gap-1 text-caption text-danger-text">
          <AlertTriangleIcon size={14} className="mt-[2px] shrink-0" />
          {error}
        </p>
      ) : helper ? (
        <p id={`${id}-h`} className="text-caption text-ink-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

/** The first issue whose path is `path` or lives under it (`options[1].text` for `options[1]`). */
export function issueFor(
  issues: ReadonlyArray<{ path: string; code: string; message: string }>,
  path: string,
  bijoy: string,
): string | undefined {
  const i = issues.find((x) => x.path === path || x.path.startsWith(`${path}.`));
  if (!i) return undefined;
  return i.code === 'BIJOY_DETECTED' ? bijoy : i.message;
}
