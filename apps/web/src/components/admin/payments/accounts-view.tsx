'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { AccountListDTO, AccountRowDTO } from '@/dto/admin/payments';
import type { Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';

// ADM-19 Receiving accounts and OV-41 account drawer (PRD I.3, J.9). Rows: method, msisdn, label (free text), active
// toggle. Deviation noted in the PR: no "primary" flag or separate "type" column exists, so students are shown the
// oldest active account (what the checkout already does) and `method` is the only type.

export type AccountsStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';
export type AccountSaveResponse = { ok: true } | { ok: false; code: string };
export interface AccountFormValues {
  msisdn: string;
  label: string;
  isActive: boolean;
}

export function AccountDrawer({
  t,
  initial,
  offline,
  onSave,
  onClose,
  initialError,
}: {
  t: Dict;
  /** null = create. */
  initial: AccountRowDTO | null;
  offline: boolean;
  onSave?: ((v: AccountFormValues) => Promise<AccountSaveResponse>) | undefined;
  onClose: () => void;
  initialError?: string;
}) {
  const a = t.adminAccounts;
  const [v, setV] = useState<AccountFormValues>({
    msisdn: initial?.msisdn ?? '',
    label: initial?.label ?? '',
    isActive: initial?.isActive ?? true,
  });
  const [error, setError] = useState(initialError ?? '');
  const [fieldError, setFieldError] = useState<{ msisdn?: string; label?: string }>({});
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!onSave) return;
    const fe: { msisdn?: string; label?: string } = {};
    if (!v.msisdn.trim()) fe.msisdn = a.errors.INVALID_MSISDN;
    if (!v.label.trim()) fe.label = a.errors.BAD_REQUEST;
    setFieldError(fe);
    if (Object.keys(fe).length) return;
    setSaving(true);
    setError('');
    try {
      const r = await onSave({ ...v, msisdn: v.msisdn.trim(), label: v.label.trim() });
      if (r.ok) onClose();
      else if (r.code === 'INVALID_MSISDN') setFieldError({ msisdn: a.errors.INVALID_MSISDN });
      else {
        const errs: Record<string, string> = a.errors;
        setError(errs[r.code] ?? a.errors.failed);
      }
    } catch {
      setError(a.errors.failed);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Drawer
      open
      onRequestClose={onClose}
      title={initial ? a.drawerEdit : a.drawerNew}
      closeLabel={t.common.close}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {a.cancel}
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={offline || !onSave}
            loading={saving}
            loadingLabel={a.saving}
          >
            {a.save}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {error && <Banner tone="error">{error}</Banner>}
        <p className="text-caption text-ink-muted">{a.method.BKASH_SEND_MONEY}</p>
        <TextField
          label={a.msisdn}
          inputMode="tel"
          value={v.msisdn}
          onChange={(e) => setV((p) => ({ ...p, msisdn: e.target.value }))}
          error={fieldError.msisdn}
          autoComplete="off"
        />
        <TextField
          label={a.label}
          helper={a.labelHelp}
          value={v.label}
          maxLength={80}
          onChange={(e) => setV((p) => ({ ...p, label: e.target.value }))}
          error={fieldError.label}
        />
        <label className="flex min-h-12 items-center gap-3 text-ui text-ink">
          <input
            type="checkbox"
            className="size-5"
            checked={v.isActive}
            onChange={(e) => setV((p) => ({ ...p, isActive: e.target.checked }))}
          />
          {a.isActive}
        </label>
      </form>
    </Drawer>
  );
}

export function AccountsView({
  t,
  user,
  nav,
  status,
  data,
  onCreate,
  onUpdate,
  signOutAction,
  referenceId,
  previewDrawer,
  previewError,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: AccountsStatus;
  data: AccountListDTO;
  onCreate?: (v: AccountFormValues) => Promise<AccountSaveResponse>;
  onUpdate?: (id: string, v: Partial<AccountFormValues>) => Promise<AccountSaveResponse>;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
  /** Gallery: open the drawer for a new account ('new') or for the first row ('edit'). */
  previewDrawer?: 'new' | 'edit';
  previewError?: string;
}) {
  const a = t.adminAccounts;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const [drawer, setDrawer] = useState<{ row: AccountRowDTO | null } | null>(
    previewDrawer === 'new'
      ? { row: null }
      : previewDrawer === 'edit'
        ? { row: data.items[0] ?? null }
        : null,
  );
  const [toggling, setToggling] = useState<string | null>(null);

  const refresh = () => router.refresh();
  const toggle = async (row: AccountRowDTO) => {
    if (!onUpdate) return;
    setToggling(row.id);
    try {
      await onUpdate(row.id, { isActive: !row.isActive });
      refresh();
    } finally {
      setToggling(null);
    }
  };
  const saveFor = (row: AccountRowDTO | null) =>
    row
      ? onUpdate &&
        (async (v: AccountFormValues) => {
          const r = await onUpdate(row.id, v);
          if (r.ok) refresh();
          return r;
        })
      : onCreate &&
        (async (v: AccountFormValues) => {
          const r = await onCreate(v);
          if (r.ok) refresh();
          return r;
        });

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/payment-accounts"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title text-ink desktop:text-display">{a.title}</h1>
          <Button onClick={() => setDrawer({ row: null })} disabled={offline || !onCreate}>
            {a.newButton}
          </Button>
        </div>
        <p className="text-ui text-ink-muted">{a.description}</p>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {status === 'loading' && (
          <DelayedSkeleton label={a.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={a.failed}
            referenceLabel={a.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={refresh}>
                {t.common.retry}
              </Button>
            }
          />
        )}
        {status === 'empty' && <Banner tone="warning">{a.empty}</Banner>}
        {(status === 'success' || status === 'offline') && (
          <ul
            className="flex flex-col divide-y divide-hairline border-y border-hairline"
            data-testid="account-rows"
          >
            {data.items.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
                data-testid="account-row"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="num text-ui text-ink">{r.msisdn}</span>
                  <span className="text-caption text-ink-muted">
                    {a.method[r.method]} · {r.label}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'rounded-pill px-2 py-0.5 text-caption',
                      r.isActive ? 'bg-success-tint text-success-text' : 'bg-tint text-ink-muted',
                    )}
                  >
                    {r.isActive ? a.active : a.inactive}
                  </span>
                  <Button
                    variant="secondary"
                    onClick={() => void toggle(r)}
                    disabled={offline || !onUpdate}
                    loading={toggling === r.id}
                    loadingLabel={a.saving}
                  >
                    {r.isActive ? a.turnOff : a.turnOn}
                  </Button>
                  <Button variant="ghost" onClick={() => setDrawer({ row: r })} disabled={offline}>
                    {a.edit}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {drawer && (
        <AccountDrawer
          t={t}
          initial={drawer.row}
          offline={offline}
          onClose={() => setDrawer(null)}
          onSave={saveFor(drawer.row)}
          {...(previewError ? { initialError: previewError } : {})}
        />
      )}
    </AdminShell>
  );
}
