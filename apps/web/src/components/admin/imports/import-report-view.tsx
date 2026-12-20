'use client';

import Link from 'next/link';
import { useState } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type {
  ImportBatchDTO,
  ImportRowAction,
  ImportRowDetailDTO,
  RollbackPreviewDTO,
} from '@/dto/admin/imports';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { ChevronRightIcon } from '@/components/ui/icons';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { ActionChip, BatchStatusChip, formatWhen } from './chips';
import { RollbackDialog, type RollbackStatus } from './rollback-dialog';
import { RowDrawer } from './row-drawer';

export type ImportReportStatus = 'success' | 'loading' | 'error' | 'offline';

export interface ReportPreview {
  openRowId?: string;
  rollback?: { status: RollbackStatus; typed?: string };
}

const FILTERS: ImportRowAction[] = [
  'ERROR',
  'HELD_DUPLICATE',
  'CREATE',
  'NEW_VERSION',
  'METADATA_ONLY',
  'SKIP_IDENTICAL',
];

/** ADM-06: what happened, row by row. Errors come first; rolling back is a deliberate, separate step. */
export function ImportReportView({
  t,
  lang,
  user,
  nav,
  status,
  batch,
  rows,
  rollbackPreview,
  preview,
  referenceId,
  signOutAction,
  onRetry,
}: {
  t: Dict;
  lang: Lang;
  user: ShellUser;
  nav: NavItem[];
  status: ImportReportStatus;
  batch?: ImportBatchDTO;
  rows: ImportRowDetailDTO[];
  rollbackPreview?: RollbackPreviewDTO;
  preview?: ReportPreview;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
}) {
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const [filter, setFilter] = useState<ImportRowAction | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(preview?.openRowId ?? null);
  const [rolling, setRolling] = useState(preview?.rollback !== undefined);
  const n = (v: number) => formatCount(v, lang);

  const by = (a: ImportRowAction) => batch?.counts.byAction[a] ?? 0;
  const errors = by('ERROR');
  const canRollBack = batch?.status === 'COMMITTED' || batch?.status === 'PARTIAL';
  const shown = filter ? rows.filter((r) => r.action === filter) : rows;
  const row = rows.find((r) => r.id === openRow);

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/imports"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[960px] flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Link href="/admin/imports" className="text-caption text-brand">
            {t.imports.report.back}
          </Link>
          <h1 className="text-title text-ink desktop:text-display">{t.imports.report.title}</h1>
        </div>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-24" />
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14" />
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

        {(status === 'success' || status === 'offline') && batch && (
          <>
            <section className="flex flex-col gap-3 rounded-control border border-hairline bg-surface p-4">
              <p className="num break-all text-section text-ink">{batch.fileName}</p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted">
                <BatchStatusChip t={t} status={batch.status} />
                <span>{t.imports.modes[batch.mode]}</span>
                <span>{fmt(t.imports.report.by, { name: batch.createdByName })}</span>
                <span>{formatWhen(batch.committedAt ?? batch.createdAt, lang)}</span>
              </p>
              <dl className="grid grid-cols-2 gap-2 tablet:grid-cols-3 desktop:grid-cols-6">
                {FILTERS.map((a) => (
                  <div key={a} className="flex flex-col gap-1 rounded-control bg-tint px-3 py-2">
                    <dt>
                      <ActionChip t={t} action={a} />
                    </dt>
                    <dd className="num text-title text-ink">{n(by(a))}</dd>
                  </div>
                ))}
              </dl>
              {batch.status === 'ROLLED_BACK' && (
                <Banner tone="info">{t.imports.report.rolledBackNote}</Banner>
              )}
              {errors > 0 && batch.status !== 'ROLLED_BACK' && (
                <p className="text-ui text-ink-muted">{t.imports.report.errorsHelp}</p>
              )}
              <div className="flex flex-col gap-2 tablet:flex-row">
                {errors > 0 && (
                  <Button disabled={offline}>{t.imports.report.downloadFailed}</Button>
                )}
                {batch.status !== 'ROLLED_BACK' && batch.status !== 'DISCARDED' && (
                  <Button
                    variant="secondary"
                    disabled={offline || !canRollBack}
                    onClick={() => setRolling(true)}
                  >
                    {t.imports.report.rollback}
                  </Button>
                )}
              </div>
              {!canRollBack && batch.status !== 'ROLLED_BACK' && batch.status !== 'DISCARDED' && (
                <p className="text-caption text-ink-muted">
                  {t.imports.report.rollbackUnavailable}
                </p>
              )}
            </section>

            <section className="flex flex-col gap-3" aria-labelledby="rows-h">
              <h2 id="rows-h" className="text-section text-ink">
                {t.imports.report.rows}
              </h2>
              <div
                role="group"
                aria-label={t.imports.report.filterLabel}
                className="flex flex-wrap gap-2"
              >
                {[null, ...FILTERS.filter((a) => by(a) > 0)].map((a) => (
                  <button
                    key={a ?? 'all'}
                    type="button"
                    aria-pressed={filter === a}
                    onClick={() => setFilter(a)}
                    className={cn(
                      'tap min-h-12 rounded-pill border-[1.5px] px-4 text-ui',
                      filter === a
                        ? 'border-brand bg-brand-tint text-brand'
                        : 'border-control bg-surface text-ink',
                    )}
                  >
                    {a ? t.imports.actions[a] : t.imports.report.filterAll}
                  </button>
                ))}
              </div>

              {shown.length === 0 ? (
                <p className="text-ui text-ink-muted">{t.imports.report.noRows}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {shown.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setOpenRow(r.id)}
                        className="flex min-h-12 w-full items-center gap-3 rounded-control border border-hairline bg-surface px-3 py-2 text-start hover:bg-tint"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="num text-ui text-ink">
                              {fmt(t.imports.review.row, { n: n(r.position) })}
                            </span>
                            <ActionChip t={t} action={r.action} />
                            {r.questionCode && (
                              <span className="num text-caption text-ink-subtle">
                                {r.questionCode}
                              </span>
                            )}
                          </span>
                          {r.messages[0] ? (
                            <span lang="bn" className="text-ui text-ink-muted">
                              {r.messages[0].message}
                              {r.messages[0].field && (
                                <span className="num ms-2 text-caption">{r.messages[0].field}</span>
                              )}
                            </span>
                          ) : (
                            <span className="num text-caption text-ink-subtle">{r.importKey}</span>
                          )}
                        </span>
                        <ChevronRightIcon size={16} className="shrink-0 text-ink-muted" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      {row && (
        <RowDrawer
          key={row.id}
          t={t}
          lang={lang}
          row={row}
          canDecide={false}
          offline={offline}
          onClose={() => setOpenRow(null)}
        />
      )}

      {rolling && batch && (
        <RollbackDialog
          t={t}
          lang={lang}
          fileName={batch.fileName}
          status={preview?.rollback?.status ?? 'ready'}
          preview={rollbackPreview}
          offline={offline}
          referenceId={referenceId}
          initialTyped={preview?.rollback?.typed}
          onClose={() => setRolling(false)}
        />
      )}
    </AdminShell>
  );
}
