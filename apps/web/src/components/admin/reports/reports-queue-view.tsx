'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmt, formatCount, type Dict } from '@/i18n';
import type { ReportGroupDTO, ReportGroupsDTO } from '@/dto/admin/reports';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Dialog } from '@/components/ui/dialog';
import { AlertTriangleIcon, ClockIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { QuestionStatusDTO } from '@/dto/admin/questions';
import { QuestionStatusChip } from '@/components/admin/questions/badges';
import type { ReportActionResponse } from '@/app/admin/reports/actions';

// ADM-14 Reports queue with OV-34 (Not a mistake / Duplicate) and OV-35 (Hide, copyright). One card per question (PRD
// J.8): its excerpt, who reported what, how long the oldest report has waited (overdue after 48 h, shown with an icon
// and text), and the actions. The server actions authorize again; hiding the button for a role is only courtesy.

export type ReportsQueueStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';
type DialogState =
  | { kind: 'resolve'; outcome: 'FIXED' | 'REJECTED' | 'DUPLICATE'; code: string }
  | { kind: 'hide'; code: string };

export interface ReportsQueueActions {
  markInReview: (input: { publicCode: string }) => Promise<ReportActionResponse>;
  resolve: (input: {
    publicCode: string;
    outcome: 'FIXED' | 'REJECTED' | 'DUPLICATE';
    note?: string;
  }) => Promise<ReportActionResponse>;
  hide: (input: { publicCode: string; note?: string }) => Promise<ReportActionResponse>;
}

export interface ReportsQueuePreview {
  dialog?: DialogState;
  reasonError?: boolean;
  failed?: boolean;
}

function GroupCard({
  g,
  t,
  lang,
  canHide,
  canOpen,
  busy,
  disabled,
  onInReview,
  onDialog,
}: {
  g: ReportGroupDTO;
  t: Dict;
  lang: 'bn';
  canHide: boolean;
  canOpen: boolean;
  busy: boolean;
  disabled: boolean;
  onInReview: (code: string) => void;
  onDialog: (d: DialogState) => void;
}) {
  const r = t.reportsAdmin;
  const hasOpen = g.reports.some((x) => x.status === 'OPEN');
  const extra = g.total - g.reports.length;
  return (
    <li
      className="flex flex-col gap-3 rounded-control border border-hairline bg-surface p-3 tablet:p-4"
      data-testid="report-group"
    >
      <div className="flex flex-wrap items-center gap-2">
        {canOpen ? (
          <Link
            href={`/admin/questions/${g.publicCode}`}
            className="num text-ui text-brand underline"
          >
            {g.publicCode}
          </Link>
        ) : (
          <span className="num text-ui text-ink">{g.publicCode}</span>
        )}
        <QuestionStatusChip t={t} status={g.questionStatus as QuestionStatusDTO} />
        {g.overdue && (
          <span
            className="inline-flex items-center gap-1 rounded-pill bg-danger-tint px-2 py-0.5 text-caption text-danger-text"
            data-testid="overdue"
          >
            <AlertTriangleIcon size={14} />
            {r.overdue}
          </span>
        )}
      </div>
      <p className="line-clamp-3 text-ui text-ink">{g.excerpt}</p>
      <p className="num flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted">
        <span>{fmt(r.reporters, { n: formatCount(g.total, lang) })}</span>
        {g.signedIn > 0 && <span>{fmt(r.signedIn, { n: formatCount(g.signedIn, lang) })}</span>}
        <span className="inline-flex items-center gap-1">
          <ClockIcon size={14} />
          {fmt(r.hours, { n: formatCount(g.ageHours, lang) })}
        </span>
        {g.currentVersionNo !== null && (
          <span>{fmt(r.currentVersion, { n: formatCount(g.currentVersionNo, lang) })}</span>
        )}
      </p>

      <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
        {g.reports.map((x) => (
          <li key={x.id} className="flex flex-col gap-1 py-2" data-testid="report-line">
            <p className="flex flex-wrap items-center gap-x-2 text-ui text-ink">
              <span>{t.student.reports.category[x.category]}</span>
              <span className="text-caption text-ink-muted">
                {r.reporter[x.reporter]} · {fmt(r.version, { n: formatCount(x.versionNo, lang) })} ·{' '}
                {r.status[x.status === 'IN_REVIEW' ? 'IN_REVIEW' : 'OPEN']}
              </span>
            </p>
            <p className={cn('text-ui', x.comment ? 'text-ink' : 'text-ink-subtle')}>
              {x.comment ?? r.noComment}
            </p>
          </li>
        ))}
        {extra > 0 && (
          <li className="py-2 text-caption text-ink-muted">
            {fmt(r.moreReports, { n: formatCount(extra, lang) })}
          </li>
        )}
      </ul>

      <div className="flex flex-wrap gap-2">
        {canOpen && (
          <>
            <Link href={`/admin/questions/${g.publicCode}`} className={buttonClass('primary')}>
              {r.actions.open}
            </Link>
            <Link
              href={`/admin/questions/${g.publicCode}/edit?from=reports`}
              className={buttonClass('secondary')}
            >
              {t.contentAdmin.list.edit}
            </Link>
          </>
        )}
        {hasOpen && (
          <Button
            variant="secondary"
            disabled={disabled || busy}
            onClick={() => onInReview(g.publicCode)}
          >
            {r.actions.inReview}
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={disabled || busy}
          onClick={() => onDialog({ kind: 'resolve', outcome: 'FIXED', code: g.publicCode })}
        >
          {r.actions.fixed}
        </Button>
        <Button
          variant="secondary"
          disabled={disabled || busy}
          onClick={() => onDialog({ kind: 'resolve', outcome: 'REJECTED', code: g.publicCode })}
        >
          {r.actions.notMistake}
        </Button>
        <Button
          variant="secondary"
          disabled={disabled || busy}
          onClick={() => onDialog({ kind: 'resolve', outcome: 'DUPLICATE', code: g.publicCode })}
        >
          {r.actions.duplicate}
        </Button>
        {canHide && g.questionStatus === 'PUBLISHED' && (
          <Button
            variant="destructive"
            disabled={disabled || busy}
            onClick={() => onDialog({ kind: 'hide', code: g.publicCode })}
          >
            {r.actions.hide}
          </Button>
        )}
      </div>
    </li>
  );
}

export function ReportsQueueView({
  t,
  user,
  nav,
  status,
  data,
  moreHref,
  canHide,
  canOpen,
  actions,
  referenceId,
  signOutAction,
  preview,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: ReportsQueueStatus;
  data: ReportGroupsDTO;
  moreHref?: string | null;
  /** Admin and Super Admin (OV-35). */
  canHide: boolean;
  /** ADM-08 needs `question.edit`: Admin has no such right, so it gets no link into it. */
  canOpen: boolean;
  actions?: ReportsQueueActions;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  preview?: ReportsQueuePreview;
}) {
  const r = t.reportsAdmin;
  const router = useRouter();
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const [dialog, setDialog] = useState<DialogState | null>(preview?.dialog ?? null);
  const [note, setNote] = useState('');
  const [needReason, setNeedReason] = useState(preview?.reasonError === true);
  const [message, setMessage] = useState<string | null>(preview?.failed ? r.toast.failed : null);
  const [pending, start] = useTransition();

  const say = (res: ReportActionResponse) => {
    if (res.ok) return setMessage(r.toast.done);
    const map = {
      forbidden: r.toast.forbidden,
      not_found: r.toast.notFound,
      nothing_open: r.toast.nothing,
      not_published: r.toast.notPublished,
      invalid: r.toast.failed,
    } as const;
    setMessage(map[res.error]);
  };
  const run = (job: () => Promise<ReportActionResponse> | undefined) =>
    start(async () => {
      setMessage(null);
      try {
        const res = await job();
        if (!res) return;
        say(res);
        if (res.ok) {
          setDialog(null);
          setNote('');
          router.refresh();
        }
      } catch {
        setMessage(r.toast.failed);
      }
    });

  const closeDialog = () => {
    setDialog(null);
    setNote('');
    setNeedReason(false);
  };
  const confirm = () => {
    if (!dialog || !actions) return;
    if (dialog.kind === 'hide') {
      run(() =>
        actions.hide({ publicCode: dialog.code, ...(note.trim() ? { note: note.trim() } : {}) }),
      );
      return;
    }
    if (dialog.outcome !== 'FIXED' && !note.trim()) return setNeedReason(true);
    run(() =>
      actions.resolve({
        publicCode: dialog.code,
        outcome: dialog.outcome,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    );
  };

  const reasonRequired = dialog?.kind === 'resolve' && dialog.outcome !== 'FIXED';
  const title =
    dialog?.kind === 'hide'
      ? r.hide.title
      : dialog?.outcome === 'FIXED'
        ? r.resolve.fixedTitle
        : dialog?.outcome === 'DUPLICATE'
          ? r.resolve.duplicateTitle
          : r.resolve.notMistakeTitle;

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/reports"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{r.title}</h1>
        {status === 'success' && (
          <p className="num text-ui text-ink-muted">
            {fmt(r.count, { n: formatCount(data.openCount, 'bn') })}
          </p>
        )}
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {message && (
          <p role="status" className="text-ui text-ink" data-testid="reports-message">
            {message}
          </p>
        )}

        {status === 'loading' && (
          <DelayedSkeleton label={r.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-40" />
              ))}
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={r.failed}
            referenceLabel={t.common.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={() => router.refresh()}>
                {t.common.retry}
              </Button>
            }
          />
        )}
        {status === 'empty' && <EmptyState message={r.empty} />}

        {(status === 'success' || status === 'offline') && (
          <ul className="flex flex-col gap-3" data-testid="report-groups">
            {data.groups.map((g) => (
              <GroupCard
                key={g.publicCode}
                g={g}
                t={t}
                lang="bn"
                canHide={canHide}
                canOpen={canOpen}
                busy={pending}
                disabled={offline || !actions}
                onInReview={(code) => run(() => actions?.markInReview({ publicCode: code }))}
                onDialog={(d) => {
                  setMessage(null);
                  setDialog(d);
                }}
              />
            ))}
          </ul>
        )}
        {moreHref && (status === 'success' || status === 'offline') && (
          <div>
            <Link href={moreHref} className={buttonClass('secondary')}>
              {r.more}
            </Link>
          </div>
        )}
      </div>

      <Dialog open={dialog !== null} onClose={closeDialog} title={title} wide>
        {dialog && (
          <div className="flex flex-col gap-4">
            <p className="text-ui text-ink-muted">
              {dialog.kind === 'hide'
                ? r.hide.body
                : dialog.outcome === 'FIXED'
                  ? r.resolve.fixedBody
                  : r.resolve.reasonBody}
            </p>
            <div className="flex flex-col gap-1">
              <label htmlFor="report-note" className="text-ui text-ink">
                {dialog.kind === 'hide'
                  ? r.hide.noteLabel
                  : reasonRequired
                    ? r.resolve.reasonLabel
                    : r.resolve.noteLabel}
              </label>
              <textarea
                id="report-note"
                value={note}
                maxLength={500}
                rows={3}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (e.target.value.trim()) setNeedReason(false);
                }}
                aria-invalid={needReason || undefined}
                className="w-full rounded-control border-[1.5px] border-control bg-surface p-3 text-ui text-ink"
              />
              {needReason && (
                <p role="alert" className="flex items-center gap-2 text-ui text-danger-text">
                  <AlertTriangleIcon size={18} />
                  {r.resolve.reasonRequired}
                </p>
              )}
            </div>
            {message && dialog && (
              <p role="alert" className="text-ui text-danger-text">
                {message}
              </p>
            )}
            {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
            <div className="flex flex-col gap-3">
              <Button
                variant={dialog.kind === 'hide' ? 'destructive' : 'primary'}
                fullWidth
                loading={pending}
                loadingLabel={t.common.working}
                disabled={offline || !actions}
                onClick={confirm}
              >
                {dialog.kind === 'hide' ? r.hide.confirm : r.resolve.confirm}
              </Button>
              <Button variant="ghost" fullWidth onClick={closeDialog}>
                {r.resolve.cancel}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminShell>
  );
}
