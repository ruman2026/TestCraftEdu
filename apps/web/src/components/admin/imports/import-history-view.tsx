'use client';

import Link from 'next/link';
import { type Dict, type Lang } from '@/i18n';
import type { ImportBatchDTO } from '@/dto/admin/imports';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { PlusIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { BatchStatusChip, countsLine, formatWhen } from './chips';

export type ImportHistoryStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

/** Unfinished batches reopen in the wizard; finished ones open their report. */
const batchHref = (b: ImportBatchDTO) =>
  b.status === 'VALIDATING' || b.status === 'VALIDATED' || b.status === 'COMMITTING'
    ? `/admin/imports/new?batch=${b.id}`
    : `/admin/imports/${b.id}`;

/** ADM-05: past batches. Table from tablet up, a two-line card per batch on a phone. */
export function ImportHistoryView({
  t,
  lang,
  user,
  nav,
  status,
  batches,
  moreHref,
  referenceId,
  signOutAction,
  onRetry,
}: {
  t: Dict;
  lang: Lang;
  user: ShellUser;
  nav: NavItem[];
  status: ImportHistoryStatus;
  batches: ImportBatchDTO[];
  /** Next page of older batches (cursor in the URL), when there is one. */
  moreHref?: string | null;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
}) {
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const h = t.imports.history;
  const newButton = (
    <Link href="/admin/imports/new" className={buttonClass('primary')}>
      <PlusIcon size={18} />
      {t.imports.newImport}
    </Link>
  );

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/imports"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1040px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{t.imports.historyTitle}</h1>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3].map((i) => (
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

        {status === 'empty' && <EmptyState message={t.imports.historyEmpty} action={newButton} />}

        {(status === 'success' || status === 'offline') && (
          <>
            <div>{newButton}</div>

            <ul className="flex flex-col gap-2 tablet:hidden">
              {batches.map((b) => (
                <li key={b.id}>
                  <Link
                    href={batchHref(b)}
                    className="flex flex-col gap-2 rounded-control border border-hairline bg-surface p-3 hover:bg-tint"
                  >
                    <span className="num break-all text-ui text-ink">{b.fileName}</span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <BatchStatusChip t={t} status={b.status} />
                      <span className="text-caption text-ink-muted">{t.imports.modes[b.mode]}</span>
                    </span>
                    <span className="text-ui text-ink">{countsLine(t, lang, b.counts)}</span>
                    <span className="text-caption text-ink-muted">
                      {b.createdByName} · {formatWhen(b.committedAt ?? b.createdAt, lang)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto tablet:block">
              <table className="w-full border-collapse text-start text-ui">
                <thead>
                  <tr className="border-b border-hairline text-caption text-ink-muted">
                    {(['file', 'mode', 'status', 'result', 'by', 'at'] as const).map((c) => (
                      <th key={c} scope="col" className="px-3 py-2 text-start font-normal">
                        {h.columns[c]}
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-2">
                      <span className="sr-only">{h.open}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id} className="border-b border-hairline align-top">
                      <th
                        scope="row"
                        className="num px-3 py-2 text-start font-normal break-all text-ink"
                      >
                        {b.fileName}
                      </th>
                      <td className="px-3 py-2 text-ink">{t.imports.modes[b.mode]}</td>
                      <td className="px-3 py-2">
                        <BatchStatusChip t={t} status={b.status} />
                      </td>
                      <td className="px-3 py-2 text-ink">{countsLine(t, lang, b.counts)}</td>
                      <td className="px-3 py-2 text-ink">{b.createdByName}</td>
                      <td className="px-3 py-2 text-ink">
                        {b.committedAt ? formatWhen(b.committedAt, lang) : h.pending}
                      </td>
                      <td className="px-3 py-2">
                        <Link
                          href={batchHref(b)}
                          aria-label={`${h.open}: ${b.fileName}`}
                          className={buttonClass('ghost')}
                        >
                          {h.open}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {moreHref && (
              <div>
                <Link href={moreHref} className={buttonClass('secondary')}>
                  {t.imports.history.more}
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </AdminShell>
  );
}
