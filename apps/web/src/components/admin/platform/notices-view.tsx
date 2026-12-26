'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { whenText } from '@/components/exam/format';
import { NoteField } from '@/components/admin/payments/shared';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import {
  ADMIN_NOTICE_AUDIENCES,
  type CreateNoticeInput,
  type NoticeListDTO,
  type NoticeRowDTO,
  type UpdateNoticeInput,
} from '@/dto/admin/notices';
import { fmt, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { Chip, ErrorLine, LIST_CLASS, platformError, type PlatformResult } from './shared';

// ADM-22 Notices + OV-30 notice drawer (PRD J, C.11). Admin and Super Admin author broadcast notices: audience, an optional
// HSC year, a start / end window (Dhaka time), pinned. A draft is invisible to students; "delete" is ARCHIVED (the read
// receipts stay). Filters are a plain GET form; "more" is a link (cursor pagination).

export type NoticesStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

export interface NoticeActions {
  create?: (v: CreateNoticeInput) => Promise<PlatformResult>;
  update?: (id: string, v: UpdateNoticeInput) => Promise<PlatformResult>;
  transition?: (id: string, action: 'publish' | 'archive' | 'restore') => Promise<PlatformResult>;
}

const STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
const DHAKA_MS = 6 * 3_600_000;

/** An ISO instant -> the value of a `datetime-local` input in Dhaka time. */
const toLocal = (iso: string | null): string =>
  iso ? new Date(new Date(iso).getTime() + DHAKA_MS).toISOString().slice(0, 16) : '';
/** A `datetime-local` value (Dhaka time) -> an ISO instant. */
const fromLocal = (v: string): string => new Date(`${v}:00+06:00`).toISOString();

function audienceText(t: Dict, n: Pick<NoticeRowDTO, 'audience' | 'audienceHscYear'>): string {
  const a = t.adminPlatform.notices.audience;
  return n.audience === 'HSC_YEAR'
    ? fmt(a.HSC_YEAR, { year: String(n.audienceHscYear ?? '') })
    : a[n.audience];
}

export function NoticesView({
  t,
  user,
  nav,
  status,
  data,
  statusFilter,
  moreHref,
  actions,
  initialDrawer,
  drawerError,
  signOutAction,
  referenceId,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: NoticesStatus;
  data: NoticeListDTO;
  statusFilter: string | undefined;
  moreHref: string | null;
  actions?: NoticeActions;
  /** Gallery: open the drawer from the start (`new`, or the id of a listed notice to edit) and show `drawerError` in it. */
  initialDrawer?: 'new' | { editId: string };
  drawerError?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
}) {
  const l = t.adminPlatform.notices;
  const c = t.adminPlatform.common;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const [drawer, setDrawer] = useState<'new' | { editId: string } | null>(initialDrawer ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rowError, setRowError] = useState('');
  const editing =
    typeof drawer === 'object' && drawer
      ? data.items.find((n) => n.id === drawer.editId)
      : undefined;

  const transition = async (n: NoticeRowDTO, action: 'publish' | 'archive' | 'restore') => {
    if (!actions?.transition) return;
    setBusy(n.id);
    setRowError('');
    try {
      const r = await actions.transition(n.id, action);
      if (!r.ok) setRowError(platformError(t, r.code));
    } catch {
      setRowError(c.errors.failed);
    } finally {
      setBusy(null);
    }
  };

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/notices"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[980px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title text-ink desktop:text-display">{l.title}</h1>
          <Button onClick={() => setDrawer('new')}>{l.newButton}</Button>
        </div>
        <p className="text-ui text-ink-muted">{l.description}</p>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        <form
          method="get"
          className="flex flex-col gap-3 rounded-card border border-hairline p-3 desktop:flex-row desktop:items-end"
        >
          <SelectField
            label={l.statusLabel}
            name="status"
            defaultValue={statusFilter ?? ''}
            options={[
              { value: '', label: c.all },
              ...STATUSES.map((s) => ({ value: s, label: l.status[s] })),
            ]}
          />
          <Button type="submit" variant="secondary">
            {c.apply}
          </Button>
        </form>
        {rowError && <Banner tone="error">{rowError}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={l.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={l.failed}
            referenceLabel={c.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={() => router.refresh()}>
                {t.common.retry}
              </Button>
            }
          />
        )}
        {status === 'empty' && <EmptyState message={statusFilter ? l.emptyFiltered : l.empty} />}

        {(status === 'success' || status === 'offline') && (
          <ul className={LIST_CLASS} data-testid="notice-rows">
            {data.items.map((n) => (
              <li key={n.id} data-testid="notice-row" className="flex flex-col gap-2 py-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-ui text-ink">{n.title}</span>
                  <Chip
                    tone={
                      n.status === 'PUBLISHED'
                        ? 'success'
                        : n.status === 'DRAFT'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {l.status[n.status]}
                  </Chip>
                  {n.live && <Chip tone="success">{l.live}</Chip>}
                  {n.isPinned && <Chip tone="brand">{l.pinned}</Chip>}
                  <Chip>{audienceText(t, n)}</Chip>
                </span>
                <p className="line-clamp-2 text-ui text-ink-muted">{n.body}</p>
                <p className="text-caption text-ink-muted">
                  {n.endsAt
                    ? fmt(l.range, {
                        from: whenText(n.startsAt, 'bn'),
                        to: whenText(n.endsAt, 'bn'),
                      })
                    : fmt(l.from, { from: whenText(n.startsAt, 'bn') })}
                </p>
                <div className="flex flex-wrap gap-2">
                  {n.status !== 'ARCHIVED' && (
                    <Button variant="secondary" onClick={() => setDrawer({ editId: n.id })}>
                      {l.edit}
                    </Button>
                  )}
                  {n.status === 'DRAFT' && (
                    <Button
                      loading={busy === n.id}
                      loadingLabel={c.working}
                      disabled={offline || !actions?.transition}
                      onClick={() => void transition(n, 'publish')}
                    >
                      {l.publish}
                    </Button>
                  )}
                  {n.status !== 'ARCHIVED' && (
                    <Button
                      variant="ghost"
                      disabled={offline || !actions?.transition || busy === n.id}
                      onClick={() => void transition(n, 'archive')}
                    >
                      {l.archive}
                    </Button>
                  )}
                  {n.status === 'ARCHIVED' && (
                    <Button
                      variant="secondary"
                      loading={busy === n.id}
                      loadingLabel={c.working}
                      disabled={offline || !actions?.transition}
                      onClick={() => void transition(n, 'restore')}
                    >
                      {l.restore}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {(status === 'success' || status === 'offline') && data.items.length > 0 && (
          <p className="text-caption text-ink-muted">{l.archiveHint}</p>
        )}
        {moreHref && (status === 'success' || status === 'offline') && (
          <div>
            <Link href={moreHref} className={buttonClass('secondary')}>
              {c.more}
            </Link>
          </div>
        )}
      </div>

      {drawer && (
        <NoticeDrawer
          key={editing?.id ?? 'new'}
          t={t}
          offline={offline}
          onClose={() => setDrawer(null)}
          notice={editing ?? null}
          {...(drawerError ? { initialError: drawerError } : {})}
          {...(actions?.create ? { onCreate: actions.create } : {})}
          {...(actions?.update ? { onUpdate: actions.update } : {})}
        />
      )}
    </AdminShell>
  );
}

// ───────── OV-30 ─────────

export function NoticeDrawer({
  t,
  offline,
  onClose,
  notice,
  onCreate,
  onUpdate,
  initialError,
}: {
  t: Dict;
  offline: boolean;
  onClose: () => void;
  /** null = a new notice. */
  notice: NoticeRowDTO | null;
  onCreate?: (v: CreateNoticeInput) => Promise<PlatformResult>;
  onUpdate?: (id: string, v: UpdateNoticeInput) => Promise<PlatformResult>;
  initialError?: string;
}) {
  const d = t.adminPlatform.notices.drawer;
  const l = t.adminPlatform.notices;
  const init = {
    title: notice?.title ?? '',
    body: notice?.body ?? '',
    audience: notice?.audience ?? 'ALL',
    year: notice?.audienceHscYear ? String(notice.audienceHscYear) : '',
    starts: toLocal(notice?.startsAt ?? null),
    ends: toLocal(notice?.endsAt ?? null),
    pinned: notice?.isPinned ?? false,
  };
  const [title, setTitle] = useState(init.title);
  const [body, setBody] = useState(init.body);
  const [audience, setAudience] = useState<string>(init.audience);
  const [year, setYear] = useState(init.year);
  const [starts, setStarts] = useState(init.starts);
  const [ends, setEnds] = useState(init.ends);
  const [pinned, setPinned] = useState(init.pinned);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState(initialError ?? '');
  const [working, setWorking] = useState<'draft' | 'publish' | 'save' | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty =
    title !== init.title ||
    body !== init.body ||
    audience !== init.audience ||
    year !== init.year ||
    starts !== init.starts ||
    ends !== init.ends ||
    pinned !== init.pinned;
  const requestClose = () => (dirty ? setConfirmDiscard(true) : onClose());

  const hsc = audience === 'HSC_YEAR';
  const yearNum = Number(year);
  const e = t.adminPlatform.common.errors;
  const errors = {
    title: title.trim().length === 0 ? e.BAD_REQUEST : undefined,
    body: body.trim().length === 0 ? e.BAD_REQUEST : undefined,
    year:
      hsc && !(Number.isInteger(yearNum) && yearNum >= 2000 && yearNum <= 2100)
        ? e.BAD_REQUEST
        : undefined,
    ends: starts && ends && fromLocal(ends) <= fromLocal(starts) ? e.INVALID_WINDOW : undefined,
  };
  const invalid = Object.values(errors).some(Boolean);

  const submit = async (mode: 'draft' | 'publish' | 'save') => {
    setTouched(true);
    if (invalid) return;
    const common = {
      title: title.trim(),
      body: body.trim(),
      audience: audience as (typeof ADMIN_NOTICE_AUDIENCES)[number],
      audienceHscYear: hsc ? yearNum : null,
      // An empty start means "now", also when editing (the field is pre-filled, so clearing it is a deliberate choice).
      startsAt: starts ? fromLocal(starts) : new Date().toISOString(),
      endsAt: ends ? fromLocal(ends) : null,
      isPinned: pinned,
    };
    const run = notice
      ? onUpdate && (() => onUpdate(notice.id, common))
      : onCreate && (() => onCreate({ ...common, publish: mode === 'publish' }));
    if (!run) return;
    setWorking(mode);
    setError('');
    try {
      const r = await run();
      if (r.ok) onClose();
      else setError(platformError(t, r.code));
    } catch {
      setError(e.failed);
    } finally {
      setWorking(null);
    }
  };

  const can = !offline && (notice ? Boolean(onUpdate) : Boolean(onCreate));
  return (
    <>
      <Drawer
        open
        onRequestClose={requestClose}
        title={notice ? d.editTitle : d.newTitle}
        closeLabel={t.common.close}
        footer={
          <>
            <Button variant="ghost" onClick={requestClose}>
              {d.cancel}
            </Button>
            {notice ? (
              <Button
                loading={working === 'save'}
                loadingLabel={t.adminPlatform.common.working}
                disabled={!can}
                onClick={() => void submit('save')}
              >
                {d.save}
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  loading={working === 'draft'}
                  loadingLabel={t.adminPlatform.common.working}
                  disabled={!can || working === 'publish'}
                  onClick={() => void submit('draft')}
                >
                  {d.saveDraft}
                </Button>
                <Button
                  loading={working === 'publish'}
                  loadingLabel={t.adminPlatform.common.working}
                  disabled={!can || working === 'draft'}
                  onClick={() => void submit('publish')}
                >
                  {d.savePublish}
                </Button>
              </>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField
            label={d.titleLabel}
            value={title}
            maxLength={120}
            onChange={(ev) => setTitle(ev.target.value)}
            error={touched ? errors.title : undefined}
          />
          <NoteField
            label={d.bodyLabel}
            helper={d.bodyHelp}
            rows={6}
            maxLength={2000}
            value={body}
            onChange={(ev) => setBody(ev.target.value)}
            error={touched ? errors.body : undefined}
          />
          <SelectField
            label={d.audienceLabel}
            value={audience}
            onChange={(ev) => setAudience(ev.target.value)}
            options={ADMIN_NOTICE_AUDIENCES.map((a) => ({
              value: a,
              label: a === 'HSC_YEAR' ? fmt(l.audience.HSC_YEAR, { year: '…' }) : l.audience[a],
            }))}
          />
          {hsc && (
            <TextField
              label={d.hscYearLabel}
              helper={d.hscYearHelp}
              inputMode="numeric"
              value={year}
              maxLength={4}
              onChange={(ev) => setYear(ev.target.value.replace(/\D/g, ''))}
              error={touched ? errors.year : undefined}
            />
          )}
          <TextField
            label={d.startsLabel}
            helper={d.startsHelp}
            type="datetime-local"
            value={starts}
            onChange={(ev) => setStarts(ev.target.value)}
          />
          <TextField
            label={d.endsLabel}
            helper={d.endsHelp}
            type="datetime-local"
            value={ends}
            onChange={(ev) => setEnds(ev.target.value)}
            error={touched ? errors.ends : undefined}
          />
          <label className="flex min-h-12 items-start gap-3 text-ui text-ink">
            <input
              type="checkbox"
              className="mt-1 size-6 shrink-0 accent-[var(--color-brand)]"
              checked={pinned}
              onChange={(ev) => setPinned(ev.target.checked)}
            />
            <span className="flex flex-col">
              {d.pinLabel}
              <span className="text-caption text-ink-muted">{d.pinHelp}</span>
            </span>
          </label>
          <ErrorLine error={error} />
          {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        </div>
      </Drawer>
      <Dialog open={confirmDiscard} onClose={() => setConfirmDiscard(false)} title={d.discardTitle}>
        <p className="text-ui text-ink-muted">{d.discardBody}</p>
        <div className="flex flex-col gap-3">
          <Button variant="destructive" fullWidth onClick={onClose}>
            {d.discardConfirm}
          </Button>
          <Button variant="ghost" fullWidth onClick={() => setConfirmDiscard(false)}>
            {d.keepEditing}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
