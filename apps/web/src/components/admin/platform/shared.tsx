'use client';

import { useState } from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { Dict } from '@/i18n';

// Pieces shared by ADM-20, ADM-21, ADM-22, ADM-25, ADM-26 and their overlays (P2-S9b). Callbacks are always optional on the
// views so the preview gallery can render them without a server; a view with no callback disables its submit control.

export type PlatformResult = { ok: true } | { ok: false; code: string };

/** The plain-Bengali sentence for a failed command; an unknown code falls back to the generic one. */
export function platformError(t: Dict, code: string): string {
  const e: Record<string, string> = t.adminPlatform.common.errors;
  return e[code] ?? t.adminPlatform.common.errors.failed;
}

/** `19 Mar 2026` in Dhaka time, Bengali digits. */
export function dateText(iso: string): string {
  return new Intl.DateTimeFormat('bn-BD', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

/** Runs an overlay command: shows a plain-language error, closes only on success. */
export function useCommand<T>(
  t: Dict,
  onSubmit: ((v: T) => Promise<PlatformResult>) | undefined,
  onDone: () => void,
  initialError?: string,
) {
  const [error, setError] = useState(initialError ?? '');
  const [working, setWorking] = useState(false);
  const run = async (v: T) => {
    if (!onSubmit) return;
    setWorking(true);
    setError('');
    try {
      const r = await onSubmit(v);
      if (r.ok) onDone();
      else setError(platformError(t, r.code));
    } catch {
      setError(t.adminPlatform.common.errors.failed);
    } finally {
      setWorking(false);
    }
  };
  return { error, setError, working, run };
}

export function ErrorLine({ error }: { error: string }) {
  return error ? (
    <Banner tone="error">
      <span data-testid="overlay-error">{error}</span>
    </Banner>
  ) : null;
}

/** Confirm + cancel, stacked (§4.2: full width on mobile). */
export function Footer({
  t,
  confirm,
  tone = 'primary',
  working,
  disabled,
  onClose,
}: {
  t: Dict;
  confirm: string;
  tone?: 'primary' | 'destructive';
  working: boolean;
  disabled: boolean;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <Button
        type="submit"
        variant={tone}
        fullWidth
        loading={working}
        loadingLabel={t.adminPlatform.common.working}
        disabled={disabled}
      >
        {confirm}
      </Button>
      <Button type="button" variant="ghost" fullWidth onClick={onClose}>
        {t.adminPlatform.common.cancel}
      </Button>
    </div>
  );
}

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'brand';
const TONES: Record<Tone, string> = {
  neutral: 'bg-tint text-ink',
  success: 'bg-success-tint text-success-text',
  warning: 'bg-warning-tint text-warning-text',
  danger: 'bg-danger-tint text-danger-text',
  brand: 'bg-brand-tint text-ink',
};

/** A small status pill. The text always carries the meaning; the tint only reinforces it (§2.3). */
export function Chip({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={cn('rounded-pill px-2 py-0.5 text-caption', TONES[tone])}>{children}</span>
  );
}

/** Two states every list view shares: the card list wrapper keeps the hairline rhythm of the payments queue. */
export const LIST_CLASS = 'flex flex-col divide-y divide-hairline border-y border-hairline';
