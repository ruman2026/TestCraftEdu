'use client';

import { useState } from 'react';
import type { Dict } from '@/i18n';
import { fmt, formatRelative } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import type { BulkActionRowDTO, BulkSkip } from '@/lib/questions/bulk';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';

export type BulkPageStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';
export type UndoOutcome =
  { ok: true; restored: number; skipped: BulkSkip[] } | { ok: false; error: string };

/**
 * ADM-13 bulk actions of the last 24 hours (PRD J.5): who did what to how many questions, and the undo. A member sees
 * their own actions; the Content Admin tier sees everyone's. Undo restores only what is still as the action left it.
 */
export function BulkActionsView({
  t,
  user,
  nav,
  status,
  rows,
  now,
  referenceId,
  signOutAction,
  onRetry,
  onUndo,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: BulkPageStatus;
  rows: BulkActionRowDTO[];
  /** ISO time the page was rendered; relative times are computed from it so server and browser agree. */
  now: string;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  onUndo?: (input: { bulkActionId: string }) => Promise<UndoOutcome>;
}) {
  const p = t.contentAdmin.bulkPage;
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const [busy, setBusy] = useState<string | null>(null);
  const [undone, setUndone] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const showRows = status === 'success' || status === 'offline';
  const nowDate = new Date(now);

  async function undo(row: BulkActionRowDTO) {
    if (!onUndo || busy) return;
    setBusy(row.id);
    setMessage(null);
    try {
      const r = await onUndo({ bulkActionId: row.id });
      if (r.ok) {
        setUndone((prev) => new Set([...prev, row.id]));
        setMessage({
          tone: r.skipped.length > 0 ? 'warning' : 'success',
          text:
            fmt(p.undoDone, { n: String(r.restored) }) +
            (r.skipped.length > 0
              ? ` · ${fmt(p.undoSkipped, { n: String(r.skipped.length) })}`
              : ''),
        });
      } else {
        setMessage({
          tone: 'error',
          text:
            r.error === 'expired'
              ? p.expired
              : r.error === 'already_undone'
                ? p.alreadyUndone
                : p.failed,
        });
      }
    } catch {
      setMessage({ tone: 'error', text: p.failed });
    } finally {
      setBusy(null);
    }
  }

  const left = (row: BulkActionRowDTO) => {
    const ms = new Date(row.undoUntil).getTime() - nowDate.getTime();
    if (ms <= 0) return null;
    const minutes = Math.ceil(ms / 60_000);
    return minutes >= 120
      ? fmt(p.left, { h: String(Math.floor(minutes / 60)) })
      : fmt(p.leftMinutes, { m: String(minutes) });
  };

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/bulk-actions"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{p.title}</h1>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {message && <Banner tone={message.tone}>{message.text}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-20" />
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
        {(status === 'empty' || (showRows && rows.length === 0)) && (
          <EmptyState message={p.empty} />
        )}

        {showRows && rows.length > 0 && (
          <ul
            className="flex flex-col divide-y divide-hairline border-y border-hairline"
            data-testid="bulk-rows"
          >
            {rows.map((r) => {
              const isUndone = r.undone || undone.has(r.id);
              const remaining = left(r);
              return (
                <li
                  key={r.id}
                  className="flex flex-col gap-2 py-3 tablet:flex-row tablet:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-ui text-ink">
                      {fmt(p.kind[r.kind], { n: String(r.count) })}
                      {r.chapterLabel ? ` · ${r.chapterLabel}` : ''}
                    </p>
                    <p className="text-caption text-ink-muted">
                      {r.mine ? p.you : r.actorName} ·{' '}
                      {formatRelative(new Date(r.createdAt), nowDate, 'bn')}
                      {r.skippedCount > 0
                        ? ` · ${fmt(p.skippedNote, { n: String(r.skippedCount) })}`
                        : ''}
                    </p>
                  </div>
                  {isUndone ? (
                    <span className="text-ui text-ink-muted">{p.undone}</span>
                  ) : r.canUndo && remaining ? (
                    <div className="flex flex-col items-start gap-1 tablet:items-end">
                      <Button
                        variant="secondary"
                        disabled={busy !== null || !onUndo}
                        onClick={() => void undo(r)}
                      >
                        {busy === r.id ? t.common.working : p.undo}
                      </Button>
                      <span className="text-caption text-ink-muted">{remaining}</span>
                    </div>
                  ) : (
                    <span className="text-caption text-ink-muted">
                      {remaining ? '' : p.expired}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AdminShell>
  );
}
