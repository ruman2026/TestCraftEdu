'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type {
  ImportBatchDTO,
  ImportErrorCodeCountDTO,
  ImportRowAction,
  ImportRowDTO,
  ImportRowDetailDTO,
  ImportRowFilter,
  RollbackPreviewDTO,
} from '@/dto/admin/imports';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { ChevronRightIcon } from '@/components/ui/icons';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { actionError, ActionChip, BatchStatusChip, formatWhen, msgTitle } from './chips';
import { RollbackDialog, type RollbackStatus } from './rollback-dialog';
import { RowDrawer, useRowDetail } from './row-drawer';

export type ImportReportStatus = 'success' | 'loading' | 'error' | 'offline';

export interface ReportPreview {
  openRowId?: string;
  rollback?: { status: RollbackStatus; typed?: string };
}

/** What the rollback dialog needs from the server (real page only; the gallery passes `preview`). */
export interface RollbackActions {
  loadPreview: () => Promise<RollbackPreviewDTO | null>;
  /** Returns an error code, or undefined when the rollback was queued. */
  confirm: (typedName: string) => Promise<string | undefined>;
  status: () => Promise<string | null>;
}

const FILTERS: ImportRowAction[] = [
  'ERROR',
  'HELD_DUPLICATE',
  'CREATE',
  'NEW_VERSION',
  'METADATA_ONLY',
  'SKIP_IDENTICAL',
];

const asDetail = (r: ImportRowDTO | ImportRowDetailDTO): ImportRowDetailDTO =>
  'stemText' in r ? r : { ...r, stemText: '', optionTexts: [], heldAgainst: null };

/** ADM-06: what happened, row by row. Errors come first; rolling back is a deliberate, separate step. */
export function ImportReportView({
  t,
  lang,
  user,
  nav,
  status,
  batch,
  rows,
  filter,
  filterBase,
  errorCodes = [],
  moreHref,
  downloadHref,
  loadRow,
  rollbackActions,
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
  rows: Array<ImportRowDTO | ImportRowDetailDTO>;
  /** The filter in the URL (real page). Without `filterBase` the gallery filters in the browser instead. */
  filter?: ImportRowFilter;
  /** Path the filter links point at, e.g. /admin/imports/<id>; the filter goes in the query string. */
  filterBase?: string;
  /** Error codes that occur on ERROR rows; the second filter row only exists when there are some. */
  errorCodes?: ImportErrorCodeCountDTO[];
  moreHref?: string | null;
  downloadHref?: string;
  loadRow?: (id: string) => Promise<ImportRowDetailDTO | null>;
  rollbackActions?: RollbackActions;
  rollbackPreview?: RollbackPreviewDTO;
  preview?: ReportPreview;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
}) {
  const online = useOnline();
  const router = useRouter();
  const offline = status === 'offline' || !online;
  const [local, setLocal] = useState<ImportRowFilter>({});
  const active = filterBase ? (filter ?? {}) : local;
  const [openRow, setOpenRow] = useState<string | null>(preview?.openRowId ?? null);
  const known = rows.map(asDetail);
  const detail = useRowDetail(openRow, known, loadRow);
  const n = (v: number) => formatCount(v, lang);

  // ── rollback dialog (OV-05) ──
  const [rb, setRb] = useState<{
    status: RollbackStatus;
    preview?: RollbackPreviewDTO;
    error?: string;
  } | null>(
    preview?.rollback ? { status: preview.rollback.status, preview: rollbackPreview } : null,
  );
  const openRollback = useCallback(async () => {
    if (!rollbackActions) return setRb({ status: 'ready', preview: rollbackPreview });
    setRb({ status: 'loading' });
    try {
      const p = await rollbackActions.loadPreview();
      setRb(p ? { status: 'ready', preview: p } : { status: 'error' });
    } catch {
      setRb({ status: 'error' });
    }
  }, [rollbackActions, rollbackPreview]);
  const working = rb?.status === 'working' && rollbackActions !== undefined;
  useEffect(() => {
    if (!working || !rollbackActions) return;
    const id = setInterval(() => {
      rollbackActions
        .status()
        .then((s) => {
          if (s === 'ROLLED_BACK') setRb((x) => (x ? { ...x, status: 'done' } : x));
        })
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(id);
  }, [working, rollbackActions]);

  const by = (a: ImportRowAction) => batch?.counts.byAction[a] ?? 0;
  const errors = by('ERROR');
  const canRollBack = batch?.status === 'COMMITTED' || batch?.status === 'PARTIAL';
  const shown = filterBase
    ? rows
    : rows.filter(
        (r) =>
          (!active.action || r.action === active.action) &&
          (!active.code || r.messages.some((m) => m.code === active.code)),
      );
  const hrefFor = (f: ImportRowFilter) => {
    const s = new URLSearchParams();
    if (f.action) s.set('action', f.action);
    if (f.code) s.set('code', f.code);
    const qs = s.toString();
    return qs ? `${filterBase}?${qs}` : (filterBase ?? '');
  };
  const chip = (f: ImportRowFilter, label: string, on: boolean, key: string) => {
    const cls = cn(
      'tap inline-flex min-h-12 items-center rounded-pill border-[1.5px] px-4 text-ui',
      on ? 'border-brand bg-brand-tint text-brand' : 'border-control bg-surface text-ink',
    );
    return filterBase ? (
      <Link key={key} href={hrefFor(f)} aria-current={on ? 'true' : undefined} className={cls}>
        {label}
      </Link>
    ) : (
      <button key={key} type="button" aria-pressed={on} onClick={() => setLocal(f)} className={cls}>
        {label}
      </button>
    );
  };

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
              <Button variant="secondary" onClick={onRetry ?? (() => router.refresh())}>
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
                {errors > 0 &&
                  (downloadHref && !offline ? (
                    <a href={downloadHref} download className={buttonClass('primary')}>
                      {t.imports.report.downloadFailed}
                    </a>
                  ) : (
                    <Button disabled={offline || !downloadHref}>
                      {t.imports.report.downloadFailed}
                    </Button>
                  ))}
                {batch.status !== 'ROLLED_BACK' && batch.status !== 'DISCARDED' && (
                  <Button
                    variant="secondary"
                    disabled={offline || !canRollBack}
                    onClick={() => void openRollback()}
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
                {chip({}, t.imports.report.filterAll, !active.action && !active.code, 'all')}
                {FILTERS.filter((a) => by(a) > 0).map((a) =>
                  chip({ action: a }, t.imports.actions[a], active.action === a && !active.code, a),
                )}
              </div>
              {errorCodes.length > 0 && (
                <div
                  role="group"
                  aria-label={t.imports.report.codeFilter}
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="text-caption text-ink-muted">{t.imports.report.codeFilter}</span>
                  {errorCodes.map((c) =>
                    chip(
                      { action: 'ERROR', code: c.code },
                      `${(t.imports.codes as Record<string, string>)[c.code] ?? c.code} · ${n(c.count)}`,
                      active.code === c.code,
                      `code-${c.code}`,
                    ),
                  )}
                </div>
              )}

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
                              {msgTitle(t, r.messages[0])}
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
              {moreHref && (
                <div>
                  <Link href={moreHref} className={buttonClass('secondary')}>
                    {t.imports.report.more}
                  </Link>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {detail.row && (
        <RowDrawer
          key={detail.row.id}
          t={t}
          lang={lang}
          row={detail.row}
          canDecide={false}
          offline={offline}
          loading={detail.loading}
          onClose={() => setOpenRow(null)}
        />
      )}

      {rb && batch && (
        <RollbackDialog
          t={t}
          lang={lang}
          fileName={batch.fileName}
          status={rb.status}
          preview={rb.preview}
          offline={offline}
          referenceId={referenceId}
          errorText={rb.error ? actionError(t, rb.error) : undefined}
          initialTyped={preview?.rollback?.typed}
          onRetry={() => void openRollback()}
          onConfirm={async (typed) => {
            if (!rollbackActions) return;
            setRb((x) => (x ? { ...x, status: 'working', error: undefined } : x));
            const code = await rollbackActions.confirm(typed).catch(() => 'generic');
            if (code) setRb((x) => (x ? { ...x, status: 'ready', error: code } : x));
          }}
          onClose={() => {
            const finished = rb.status === 'done';
            setRb(null);
            if (finished) router.refresh();
          }}
        />
      )}
    </AdminShell>
  );
}
