'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { numText, whenText } from '@/components/exam/format';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { SettingPreviewDTO, SettingRowDTO, SettingsPageDTO } from '@/dto/admin/settings';
import { fmt, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { Chip, ErrorLine, Footer, useCommand, type PlatformResult } from './shared';

// ADM-25 Settings + OV-29 confirm (PRD J.11, J.12). Super Admin only. Settings are grouped and typed; each row shows its
// effective value, the default, the description and who changed it last. Turning a verification switch ON first shows how
// many published questions would fail the rule today; nothing is ever unpublished automatically.

export type SettingsStatus = 'success' | 'loading' | 'error' | 'offline';
export type SettingValue = number | string | boolean | null;

export interface SettingsActions {
  preview?: (v: {
    key: string;
    value: SettingValue;
  }) => Promise<{ ok: true; preview: SettingPreviewDTO } | { ok: false; code: string }>;
  save?: (v: { key: string; value: SettingValue }) => Promise<PlatformResult>;
}

function display(t: Dict, row: Pick<SettingRowDTO, 'kind'>, v: SettingValue): string {
  const l = t.adminPlatform.settings;
  if (v === null) return l.noValue;
  if (typeof v === 'boolean') return v ? l.on : l.off;
  if (typeof v === 'number') return numText(v, 'bn');
  return v;
}

function copyFor(t: Dict, key: string): { label: string; help: string } {
  const keys: Record<string, { label: string; help: string }> = t.adminPlatform.settings.keys;
  return keys[key] ?? { label: key, help: '' };
}

export function SettingsView({
  t,
  user,
  nav,
  status,
  data,
  actions,
  initialEdit,
  signOutAction,
  referenceId,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: SettingsStatus;
  data: SettingsPageDTO;
  actions?: SettingsActions;
  /** Gallery: open OV-29 for this key from the start, with an optional draft value and error. */
  initialEdit?: { key: string; draft?: string | boolean; error?: string };
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
}) {
  const l = t.adminPlatform.settings;
  const c = t.adminPlatform.common;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const [editKey, setEditKey] = useState<string | null>(initialEdit?.key ?? null);
  const rows = data.groups.flatMap((g) => g.items);
  const editing = rows.find((r) => r.key === editKey);

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/settings"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[980px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{l.title}</h1>
        <p className="text-ui text-ink-muted">{l.description}</p>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={l.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((i) => (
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

        {(status === 'success' || status === 'offline') &&
          data.groups.map((g) => (
            <section
              key={g.group}
              aria-labelledby={`g-${g.group}`}
              className="flex flex-col gap-3 rounded-card border border-hairline p-4"
              data-testid={`settings-group-${g.group}`}
            >
              <h2 id={`g-${g.group}`} className="text-section text-ink">
                {l.groups[g.group]}
              </h2>
              {g.group === 'verification' && <Banner tone="info">{l.verificationNote}</Banner>}
              {g.items.length === 0 ? (
                <p className="text-ui text-ink-muted">{l.groupEmpty}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-hairline">
                  {g.items.map((r) => {
                    const k = copyFor(t, r.key);
                    return (
                      <li
                        key={r.key}
                        data-testid="setting-row"
                        className="flex flex-col gap-2 py-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-ui text-ink">{k.label}</span>
                          {r.isDefault && <Chip>{l.isDefault}</Chip>}
                          {r.kind === 'switch' && !r.enforced && (
                            <Chip tone="warning">{l.notEnforced}</Chip>
                          )}
                        </div>
                        {k.help && <p className="text-caption text-ink-muted">{k.help}</p>}
                        <p className="num text-ui text-ink">{display(t, r, r.value)}</p>
                        <p className="text-caption text-ink-muted">
                          {fmt(l.defaultIs, { value: display(t, r, r.default) })}
                          {' · '}
                          {r.updatedAt
                            ? fmt(l.lastChange, {
                                who: r.updatedByName ?? t.adminPlatform.detail.systemActor,
                                date: whenText(r.updatedAt, 'bn'),
                              })
                            : l.neverChanged}
                        </p>
                        {r.storedInvalid && <Banner tone="warning">{l.storedInvalid}</Banner>}
                        {r.kind === 'switch' && r.impactCount !== null && (
                          <p className="text-caption text-ink-muted" data-testid="impact-now">
                            {r.impactCount > 0
                              ? fmt(l.impactNow, { n: numText(r.impactCount, 'bn') })
                              : l.impactNone}
                          </p>
                        )}
                        {r.locked && (
                          <p className="text-caption text-ink-muted">
                            {r.key === 'requireHumanCheckToPublish' ? l.lockedHuman : l.locked}
                          </p>
                        )}
                        <div>
                          <Button
                            variant="secondary"
                            disabled={r.locked || offline}
                            onClick={() => setEditKey(r.key)}
                          >
                            {l.change}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
      </div>

      {editing && (
        <SettingDialog
          key={editing.key}
          t={t}
          row={editing}
          offline={offline}
          onClose={() => setEditKey(null)}
          {...(initialEdit?.key === editing.key && initialEdit.draft !== undefined
            ? { initialDraft: initialEdit.draft }
            : {})}
          {...(initialEdit?.key === editing.key && initialEdit.error
            ? { initialError: initialEdit.error }
            : {})}
          {...(actions?.preview ? { onPreview: actions.preview } : {})}
          {...(actions?.save ? { onSave: actions.save } : {})}
        />
      )}
    </AdminShell>
  );
}

// ───────── OV-29 ─────────

type Parsed = { ok: true; value: SettingValue } | { ok: false };

function parseDraft(row: SettingRowDTO, draft: string | boolean): Parsed {
  if (row.kind === 'switch') return { ok: true, value: draft === true };
  const text = String(draft).trim();
  if (row.kind === 'text') {
    if (text.length === 0) return { ok: true, value: null }; // empty = back to the default (nothing shown)
    return text.length <= (row.maxLength ?? 0) ? { ok: true, value: text } : { ok: false };
  }
  if (text === '') return { ok: false };
  const n = Number(text);
  if (!Number.isFinite(n)) return { ok: false };
  if (row.kind === 'int' && !Number.isInteger(n)) return { ok: false };
  if (row.min !== null && n < row.min) return { ok: false };
  if (row.max !== null && n > row.max) return { ok: false };
  return { ok: true, value: n };
}

export function SettingDialog({
  t,
  row,
  offline,
  onClose,
  onPreview,
  onSave,
  initialDraft,
  initialError,
}: {
  t: Dict;
  row: SettingRowDTO;
  offline: boolean;
  onClose: () => void;
  onPreview?: SettingsActions['preview'];
  onSave?: SettingsActions['save'];
  initialDraft?: string | boolean;
  initialError?: string;
}) {
  const d = t.adminPlatform.settings.dialog;
  const l = t.adminPlatform.settings;
  const k = copyFor(t, row.key);
  const [draft, setDraft] = useState<string | boolean>(
    initialDraft ?? (row.kind === 'switch' ? row.value === true : String(row.value ?? '')),
  );
  const [touched, setTouched] = useState(false);
  const parsed = parseDraft(row, draft);
  const next = parsed.ok ? parsed.value : undefined;
  // The value the row would have after saving; an empty text field means "default" (null).
  const effectiveNext = next === null ? row.default : next;
  const unchanged = parsed.ok && effectiveNext === row.value && (next !== null || row.isDefault);
  const turningOn = row.kind === 'switch' && draft === true && row.value !== true;

  // Live impact: ask the server when a switch is turned ON (J.11); fall back to the page's count (gallery / offline).
  const [impact, setImpact] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    if (!turningOn) {
      setImpact(null);
      setChecking(false);
      setPreviewFailed(false);
      return;
    }
    if (!onPreview) {
      setImpact(row.impactCount);
      return;
    }
    const mine = ++seq.current;
    setChecking(true);
    setPreviewFailed(false);
    onPreview({ key: row.key, value: true })
      .then((r) => {
        if (mine !== seq.current) return;
        if (r.ok) setImpact(r.preview.impactCount);
        else setPreviewFailed(true);
      })
      .catch(() => {
        if (mine === seq.current) setPreviewFailed(true);
      })
      .finally(() => {
        if (mine === seq.current) setChecking(false);
      });
  }, [turningOn, onPreview, row.key, row.impactCount]);

  const s = useCommand<{ value: SettingValue }>(
    t,
    onSave && (async (v) => onSave({ key: row.key, value: v.value })),
    onClose,
    initialError,
  );
  const invalid = touched && !parsed.ok;
  const rangeHelp =
    row.kind === 'int' || row.kind === 'float'
      ? fmt(l.range, { min: numText(row.min ?? 0, 'bn'), max: numText(row.max ?? 0, 'bn') })
      : row.kind === 'text'
        ? fmt(l.maxLength, { n: numText(row.maxLength ?? 0, 'bn') })
        : undefined;

  return (
    <Dialog open onClose={onClose} title={d.title} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!parsed.ok || unchanged || checking) return;
          void s.run({ value: parsed.value });
        }}
      >
        <div className="flex flex-col gap-1">
          <p className="text-ui text-ink">{k.label}</p>
          {k.help && <p className="text-caption text-ink-muted">{k.help}</p>}
        </div>

        {row.kind === 'switch' ? (
          <label className="flex min-h-12 items-center gap-3 text-ui text-ink">
            <input
              type="checkbox"
              className="size-6 accent-[var(--color-brand)]"
              checked={draft === true}
              onChange={(e) => setDraft(e.target.checked)}
            />
            {d.switchLabel}
          </label>
        ) : (
          <TextField
            label={d.valueLabel}
            value={String(draft)}
            onChange={(e) => setDraft(e.target.value)}
            {...(row.kind === 'text'
              ? { maxLength: row.maxLength ?? 120 }
              : {
                  type: 'number',
                  inputMode: row.kind === 'int' ? ('numeric' as const) : ('decimal' as const),
                  ...(row.min !== null ? { min: row.min } : {}),
                  ...(row.max !== null ? { max: row.max } : {}),
                  step: row.step ?? 1,
                })}
            helper={
              row.kind === 'text' ? [rangeHelp, d.textEmpty].filter(Boolean).join(' · ') : rangeHelp
            }
            error={invalid ? t.adminPlatform.common.errors.INVALID_VALUE : undefined}
          />
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ui">
          <dt className="text-ink-muted">{d.now}</dt>
          <dd className="num text-ink">{display(t, row, row.value)}</dd>
          <dt className="text-ink-muted">{d.next}</dt>
          <dd className="num text-ink">
            {parsed.ok ? display(t, row, effectiveNext ?? null) : '—'}
          </dd>
        </dl>

        {turningOn && (
          <div className="flex flex-col gap-2" data-testid="impact">
            {checking && (
              <p role="status" className="text-ui text-ink-muted">
                {d.checking}
              </p>
            )}
            {!checking && previewFailed && <Banner tone="error">{d.previewFailed}</Banner>}
            {!checking && !previewFailed && impact !== null && (
              <Banner tone={impact > 0 ? 'warning' : 'success'}>
                {impact > 0 ? fmt(d.impactTitle, { n: numText(impact, 'bn') }) : d.impactNone}
                {impact > 0 && <span className="mt-1 block">{d.impactSafe}</span>}
              </Banner>
            )}
          </div>
        )}
        {!turningOn && unchanged && touched && <Banner tone="info">{d.unchanged}</Banner>}

        <ErrorLine error={s.error} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <Footer
          t={t}
          confirm={d.confirm}
          working={s.working}
          disabled={offline || !onSave || checking || (turningOn && previewFailed)}
          onClose={onClose}
        />
        {!row.isDefault && (
          <Button
            type="button"
            variant="ghost"
            fullWidth
            disabled={offline || !onSave || s.working}
            onClick={() => void s.run({ value: null })}
          >
            {d.reset}
          </Button>
        )}
      </form>
    </Dialog>
  );
}
