'use client';

import { useState } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { RollbackPreviewDTO } from '@/dto/admin/imports';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { CheckCircleIcon } from '@/components/ui/icons';
import { ErrorState } from '@/components/ui/messages';
import { Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';

export type RollbackStatus = 'loading' | 'ready' | 'error' | 'working' | 'done';

/**
 * OV-05: what a rollback would do, in three plain lines, then "type the file name" to confirm.
 * Nothing destructive happens before the name matches (DESIGN_SYSTEM §4.2).
 */
export function RollbackDialog({
  t,
  lang,
  fileName,
  status,
  preview,
  offline,
  referenceId,
  errorText,
  initialTyped = '',
  onRetry,
  onConfirm,
  onClose,
}: {
  t: Dict;
  lang: Lang;
  fileName: string;
  status: RollbackStatus;
  preview?: RollbackPreviewDTO;
  offline: boolean;
  referenceId?: string;
  /** Shown under the file name when the server refused (e.g. the name did not match). */
  errorText?: string;
  initialTyped?: string;
  onRetry?: () => void;
  onConfirm?: (typed: string) => void;
  onClose: () => void;
}) {
  const d = t.imports.rollbackDialog;
  const [typed, setTyped] = useState(initialTyped);
  const matches = typed.trim() === fileName;
  const n = (v: number) => formatCount(v, lang);

  return (
    <Dialog open onClose={onClose} title={d.title} xwide>
      {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

      {status === 'loading' && (
        <div role="status" aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only">{d.loading}</span>
          <Skeleton className="h-6" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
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

      {status === 'done' && (
        <div className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-section text-success-text">
            <CheckCircleIcon size={20} />
            {d.done}
          </p>
          <p className="text-ui text-ink-muted">{d.doneBody}</p>
          <Button onClick={onClose}>{d.close}</Button>
        </div>
      )}

      {(status === 'ready' || status === 'working') && preview && (
        <div className="flex flex-col gap-4">
          <p className="text-ui text-ink">{d.intro}</p>
          <ul className="flex flex-col gap-3">
            {preview.deleteCount > 0 ? (
              <Line title={fmt(d.delete, { n: n(preview.deleteCount) })} help={d.deleteHelp} />
            ) : (
              <li className="rounded-control bg-tint px-3 py-3 text-ui text-ink">
                {d.nothingDeleted}
              </li>
            )}
            {preview.archiveCount > 0 && (
              <Line title={fmt(d.archive, { n: n(preview.archiveCount) })} help={d.archiveHelp} />
            )}
            {preview.versionCount > 0 && (
              <Line title={fmt(d.versions, { n: n(preview.versionCount) })} help={d.versionsHelp} />
            )}
          </ul>
          {preview.untouchedCount > 0 && (
            <p className="text-caption text-ink-muted">
              {fmt(d.untouched, { n: n(preview.untouchedCount) })}
            </p>
          )}
          {errorText && <Banner tone="error">{errorText}</Banner>}
          <TextField
            label={d.typeName}
            helper={fileName}
            value={typed}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div className="flex flex-col gap-2 tablet:flex-row tablet:justify-end">
            <Button
              variant="destructive"
              disabled={!matches || offline}
              loading={status === 'working'}
              loadingLabel={d.working}
              onClick={() => onConfirm?.(typed)}
            >
              {d.confirm}
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={status === 'working'}>
              {t.common.cancel}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Line({ title, help }: { title: string; help: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-control border border-hairline px-3 py-3">
      <span className="text-ui text-ink">{title}</span>
      <span className="text-caption text-ink-muted">{help}</span>
    </li>
  );
}
