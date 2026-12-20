'use client';

import { useEffect, useState } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { ArchiveImpactDTO } from '@/dto/admin/academic';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/states';

export type ImpactState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; impact: ArchiveImpactDTO };

/** OV-02 (shared by ADM-02 and ADM-03): says what archiving touches before it happens (PRD J.2). */
export function ArchiveImpactDialog({
  t,
  lang,
  open,
  name,
  impact,
  offline,
  busy,
  onRetry,
  onConfirm,
  onClose,
}: {
  t: Dict;
  lang: Lang;
  open: boolean;
  name: string;
  impact: ImpactState;
  offline?: boolean;
  busy?: boolean;
  onRetry: () => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const a = t.academic.archive;
  const lines: string[] =
    impact.status === 'ready'
      ? [
          impact.impact.questionCount > 0
            ? fmt(t.academic.mapped, { n: formatCount(impact.impact.questionCount, lang) })
            : '',
          impact.impact.descendantCount > 0
            ? fmt(a.below, { n: formatCount(impact.impact.descendantCount, lang) })
            : '',
          impact.impact.sourceCount > 0
            ? fmt(a.sources, { n: formatCount(impact.impact.sourceCount, lang) })
            : '',
        ].filter(Boolean)
      : [];

  return (
    <Dialog open={open} onClose={onClose} title={a.title} wide>
      <p className="text-ui text-ink-muted">{fmt(a.body, { name })}</p>

      {impact.status === 'loading' && (
        <div role="status" aria-busy="true" className="flex flex-col gap-2">
          <span className="sr-only">{a.loading}</span>
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      )}
      {impact.status === 'error' && (
        <Banner
          tone="error"
          action={
            <Button variant="secondary" onClick={onRetry}>
              {t.common.retry}
            </Button>
          }
        >
          {t.system.error.title}
        </Banner>
      )}
      {impact.status === 'ready' &&
        (lines.length > 0 ? (
          <ul className="flex flex-col gap-1 rounded-control bg-warning-tint px-4 py-3 text-ui text-warning-text">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : (
          <p className="text-ui text-ink">{a.none}</p>
        ))}

      {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

      <div className="flex flex-col gap-2 tablet:flex-row-reverse">
        <Button
          variant="destructive"
          onClick={onConfirm}
          disabled={impact.status !== 'ready' || offline}
          loading={busy}
          loadingLabel={t.academic.dialogs.saving}
        >
          {a.confirm}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {t.common.cancel}
        </Button>
      </div>
    </Dialog>
  );
}

/** Loads impact through `loadImpact` (or a local fallback in the gallery) whenever the dialog opens. */
export function useImpact(
  open: boolean,
  load: (() => Promise<ArchiveImpactDTO>) | undefined,
  fallback: ArchiveImpactDTO,
  forced?: ImpactState,
): { state: ImpactState; retry: () => void } {
  const [state, setState] = useState<ImpactState>(forced ?? { status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open || forced) return;
    let live = true;
    setState({ status: 'loading' });
    (load ? load() : Promise.resolve(fallback)).then(
      (impact) => live && setState({ status: 'ready', impact }),
      () => live && setState({ status: 'error' }),
    );
    return () => {
      live = false;
    };
    // `fallback` is rebuilt every render; only the open flag and the attempt counter drive reloads.
  }, [open, attempt, forced]);
  return { state: forced ?? state, retry: () => setAttempt((n) => n + 1) };
}
