'use client';

import Link from 'next/link';
import { useState } from 'react';
import { fmt, formatRelative, type Dict, type Lang } from '@/i18n';
import type { DeviceSessionDTO } from '@/dto/student/device-session';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { MonitorIcon, SmartphoneIcon } from '@/components/ui/icons';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { SubmitButton } from '@/components/ui/submit-button';

export type DevicesStatus = 'success' | 'loading' | 'error' | 'offline' | 'guest';

export interface DevicesViewProps {
  t: Dict;
  lang: Lang;
  status: DevicesStatus;
  sessions: DeviceSessionDTO[];
  /** Server-provided so server and client render the same relative times. */
  now: string;
  referenceId?: string;
  /** Server action: ends the session whose id is in the `sessionId` form field. */
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  /** Preview/test only: opens OV-06 for this session on first render. */
  initialPendingId?: string;
  notice?: 'signed-out';
}

/** AUTH-06 + OV-06. Works at 360 px: icon, two text lines and one 48 px action per row. */
export function DevicesView({
  t,
  lang,
  status,
  sessions,
  now,
  referenceId,
  signOutAction,
  onRetry,
  initialPendingId,
  notice,
}: DevicesViewProps) {
  const [pending, setPending] = useState<DeviceSessionDTO | null>(
    () => sessions.find((s) => s.id === initialPendingId) ?? null,
  );
  const off = status === 'offline';
  const onlyThis = sessions.length === 1 && sessions[0]?.isCurrent === true;
  const nowDate = new Date(now);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-title text-ink desktop:text-display">{t.devices.title}</h1>
        <p className="text-ui text-ink-muted">{t.devices.help}</p>
      </div>

      {notice === 'signed-out' && <Banner tone="success">{t.devices.signedOut}</Banner>}
      {off && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

      {status === 'guest' && (
        <div className="flex flex-col items-start gap-4">
          <p className="text-ui text-ink-muted">{t.devices.signInRequired}</p>
          <Link href="/login?next=%2Fme%2Fdevices" className={buttonClass('primary')}>
            {t.devices.signInRequired}
          </Link>
        </div>
      )}

      {status === 'loading' && (
        <DelayedSkeleton label={t.common.working} delayMs={0}>
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        </DelayedSkeleton>
      )}

      {status === 'error' && (
        <ErrorState
          message={t.system.error.title}
          referenceLabel={t.common.reference}
          referenceId={referenceId}
          action={
            <Button variant="secondary" onClick={onRetry}>
              {t.common.retry}
            </Button>
          }
        />
      )}

      {(status === 'success' || status === 'offline') && (
        <>
          {onlyThis && <p className="text-ui text-ink-muted">{t.devices.onlyThis}</p>}
          <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
            {sessions.map((s) => {
              const Icon = s.os === 'Android' || s.os === 'iOS' ? SmartphoneIcon : MonitorIcon;
              return (
                <li key={s.id} className="flex items-center gap-3 py-3">
                  <Icon size={24} className="shrink-0 text-ink-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui text-ink">
                      <span>{fmt(t.devices.browserOs, { browser: s.browser, os: s.os })}</span>
                      {s.isCurrent && (
                        <span className="rounded-pill bg-tint px-2 py-0.5 text-caption text-ink-muted">
                          {t.devices.thisDevice}
                        </span>
                      )}
                    </p>
                    <p className="text-caption text-ink-muted">
                      {s.isCurrent
                        ? t.devices.activeNow
                        : formatRelative(new Date(s.lastActiveAt), nowDate, lang)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    disabled={off}
                    onClick={() => setPending(s)}
                    aria-label={`${t.devices.signOut}: ${fmt(t.devices.browserOs, { browser: s.browser, os: s.os })}`}
                  >
                    {t.devices.signOut}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* OV-06: one overlay at a time; the safe choice (cancel) has initial focus. */}
      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={t.devices.confirmTitle}
      >
        <p className="text-ui text-ink-muted">{t.devices.confirmBody}</p>
        <form
          action={signOutAction}
          onSubmit={() => setTimeout(() => setPending(null), 0)}
          className="flex flex-col gap-3"
        >
          <input type="hidden" name="sessionId" value={pending?.id ?? ''} />
          <SubmitButton variant="destructive" loadingLabel={t.common.working}>
            {t.devices.confirmTitle}
          </SubmitButton>
          <Button variant="secondary" fullWidth autoFocus onClick={() => setPending(null)}>
            {t.common.cancel}
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
