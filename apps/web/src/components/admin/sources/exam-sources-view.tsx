'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ComponentProps } from 'react';
import type { Dict } from '@/i18n';
import type { SourceOptionsDTO } from '@/dto/admin/exam-sources';
import type { NavItem } from '@/lib/admin-nav';
import type { ExamSourceRowDTO } from '@/lib/questions/exam-source-admin';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import { SourceFormDialog, type SourceSaveResult } from './source-form';
import {
  SourcesWizard,
  type SourceCreate,
  type SourcePreview,
  type SourceWizardInput,
} from './sources-wizard';

export type SourcesStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';
export interface SourceFilters {
  bodyId?: string;
  year?: number;
  subjectId?: string;
  paperId?: string;
  status?: 'ACTIVE' | 'ARCHIVED';
  incomplete?: boolean;
}

/**
 * ADM-11 exam sources (PRD J.2): every board paper, its expected and present question count, archive/restore, and the
 * OV-28 wizard that creates a whole year at once. Content Admin and Super Admin only.
 */
export function ExamSourcesView({
  t,
  user,
  nav,
  status,
  rows,
  filters,
  options,
  moreHref,
  referenceId,
  signOutAction,
  onRetry,
  onPreview,
  onCreate,
  onSetStatus,
  onCreateOne,
  onUpdate,
  preview,
  galleryForm,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: SourcesStatus;
  rows: ExamSourceRowDTO[];
  filters: SourceFilters;
  options: SourceOptionsDTO;
  moreHref?: string | null;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  onPreview?: (input: SourceWizardInput) => Promise<SourcePreview>;
  onCreate?: (input: SourceWizardInput) => Promise<SourceCreate>;
  onSetStatus?: (input: {
    id: string;
    status: 'ACTIVE' | 'ARCHIVED';
  }) => Promise<{ ok: boolean; error?: string }>;
  onCreateOne?: (input: Record<string, unknown>) => Promise<SourceSaveResult>;
  onUpdate?: (input: Record<string, unknown>) => Promise<SourceSaveResult>;
  /** Gallery only: open the OV-28 wizard on a given step. */
  preview?: ComponentProps<typeof SourcesWizard>['gallery'];
  /** Gallery only: open the single-paper form to add, or to edit the first row. */
  galleryForm?: { mode: 'create' | 'edit'; error?: boolean };
}) {
  const s = t.contentAdmin.sources;
  const router = useRouter();
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const [wizard, setWizard] = useState(preview !== undefined);
  // The single-paper form: `new` adds, a row edits. Mounted only while open so every opening starts from its own data.
  const [form, setForm] = useState<'new' | ExamSourceRowDTO | null>(
    galleryForm ? (galleryForm.mode === 'edit' ? (rows[0] ?? null) : 'new') : null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const showRows = status === 'success' || status === 'offline';
  const filtered = Object.values(filters).some((v) => v !== undefined && v !== false);
  const all = { value: '', label: s.filters.all };

  async function setStatus(row: ExamSourceRowDTO, next: 'ACTIVE' | 'ARCHIVED') {
    if (!onSetStatus || busy) return;
    setBusy(row.id);
    setMessage(null);
    try {
      const r = await onSetStatus({ id: row.id, status: next });
      if (r.ok) {
        setMessage({ tone: 'success', text: s.saved });
        router.refresh();
      } else setMessage({ tone: 'error', text: s.failed });
    } catch {
      setMessage({ tone: 'error', text: s.failed });
    } finally {
      setBusy(null);
    }
  }

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/exam-sources"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1180px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title text-ink desktop:text-display">{s.title}</h1>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setForm('new')} disabled={!online}>
              {s.newOne}
            </Button>
            <Button onClick={() => setWizard(true)} disabled={!online}>
              {s.new}
            </Button>
          </div>
        </div>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {message && <Banner tone={message.tone}>{message.text}</Banner>}

        <form
          method="get"
          action="/admin/exam-sources"
          aria-label={s.title}
          className="grid grid-cols-1 gap-3 tablet:grid-cols-2 desktop:grid-cols-3"
        >
          <SelectField
            name="body"
            label={s.filters.body}
            defaultValue={filters.bodyId ?? ''}
            options={[all, ...options.bodies.map((b) => ({ value: b.id, label: b.nameBn }))]}
          />
          <TextField
            name="year"
            label={s.filters.year}
            inputMode="numeric"
            maxLength={4}
            defaultValue={filters.year ? String(filters.year) : ''}
          />
          <SelectField
            name="subject"
            label={s.filters.subject}
            defaultValue={filters.subjectId ?? ''}
            options={[all, ...options.subjects.map((x) => ({ value: x.id, label: x.nameBn }))]}
          />
          <SelectField
            name="paper"
            label={s.filters.paper}
            defaultValue={filters.paperId ?? ''}
            options={[
              all,
              ...options.papers.map((p) => ({
                value: p.id,
                label: `${p.subjectNameBn} · ${p.nameBn}`,
              })),
            ]}
          />
          <SelectField
            name="status"
            label={s.filters.status}
            defaultValue={filters.status ?? ''}
            options={[
              all,
              { value: 'ACTIVE', label: s.filters.active },
              { value: 'ARCHIVED', label: s.filters.archived },
            ]}
          />
          <label className="flex min-h-12 items-center gap-3 self-end text-ui text-ink">
            <input
              type="checkbox"
              name="incomplete"
              value="1"
              defaultChecked={filters.incomplete === true}
              className="size-6 accent-[var(--color-brand)]"
            />
            {s.filters.incomplete}
          </label>
          <div className="flex flex-wrap gap-2 tablet:col-span-2 desktop:col-span-3">
            <button type="submit" className={buttonClass('primary')}>
              {s.filters.apply}
            </button>
            {filtered && (
              <Link href="/admin/exam-sources" className={buttonClass('ghost')}>
                {s.filters.clear}
              </Link>
            )}
          </div>
        </form>

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3].map((i) => (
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
        {(status === 'empty' || (showRows && rows.length === 0)) && (
          <EmptyState message={filtered ? s.empty : s.emptyAll} />
        )}

        {showRows && rows.length > 0 && (
          <>
            <ul className="flex flex-col gap-2 tablet:hidden" data-testid="source-cards">
              {rows.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-col gap-2 rounded-control border border-hairline bg-surface p-3"
                >
                  <p className="text-ui text-ink">
                    {r.bodyNameBn} · <span className="num">{r.examYear}</span>
                  </p>
                  <p className="text-caption text-ink-muted">
                    {r.subjectNameBn}
                    {r.paperNameBn ? ` · ${r.paperNameBn}` : ''} · {s.section[r.section]}
                  </p>
                  <p className="text-caption text-ink-muted">
                    <span className="num">
                      {r.appearanceCount}/{r.expectedQuestionCount ?? '—'}
                    </span>{' '}
                    · {r.complete ? s.complete : s.incomplete}
                    {r.status === 'ARCHIVED' ? ` · ${s.archived}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" disabled={!online} onClick={() => setForm(r)}>
                      {s.edit}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy !== null || !onSetStatus}
                      onClick={() =>
                        void setStatus(r, r.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE')
                      }
                    >
                      {r.status === 'ACTIVE' ? s.archive : s.restore}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto tablet:block">
              <table
                className="w-full border-collapse text-start text-ui"
                data-testid="source-table"
              >
                <thead>
                  <tr className="border-b border-hairline text-caption text-ink-muted">
                    {(
                      [
                        'body',
                        'year',
                        'subject',
                        'section',
                        'expected',
                        'present',
                        'status',
                        'actions',
                      ] as const
                    ).map((k) => (
                      <th key={k} scope="col" className="px-3 py-2 text-start font-normal">
                        {s.columns[k]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="h-11 border-b border-hairline align-top">
                      <th scope="row" className="px-3 py-2 text-start font-normal text-ink">
                        {r.bodyNameBn}
                      </th>
                      <td className="num px-3 py-2">{r.examYear}</td>
                      <td className="px-3 py-2 text-ink">
                        {r.subjectNameBn}
                        {r.paperNameBn ? ` · ${r.paperNameBn}` : ''}
                      </td>
                      <td className="px-3 py-2">{s.section[r.section]}</td>
                      <td className="num px-3 py-2">{r.expectedQuestionCount ?? '—'}</td>
                      <td className="num px-3 py-2">{r.appearanceCount}</td>
                      <td className="px-3 py-2">
                        {r.status === 'ARCHIVED' ? (
                          s.archived
                        ) : r.complete ? (
                          <span className="text-success-text">{s.complete}</span>
                        ) : (
                          <span className="text-warning-text">{s.incomplete}</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            disabled={!online}
                            aria-label={`${s.edit}: ${r.bodyNameBn} ${r.examYear}`}
                            onClick={() => setForm(r)}
                          >
                            {s.edit}
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={busy !== null || !onSetStatus}
                            aria-label={`${r.bodyNameBn} ${r.examYear}`}
                            onClick={() =>
                              void setStatus(r, r.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE')
                            }
                          >
                            {r.status === 'ACTIVE' ? s.archive : s.restore}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {moreHref && (
              <div>
                <Link href={moreHref} className={buttonClass('secondary')}>
                  {s.more}
                </Link>
              </div>
            )}
          </>
        )}
      </div>

      {form !== null && (
        <SourceFormDialog
          key={form === 'new' ? 'new' : form.id}
          t={t}
          open
          options={options}
          row={form === 'new' ? null : form}
          onClose={() => setForm(null)}
          {...(onCreateOne ? { onCreate: onCreateOne } : {})}
          {...(onUpdate ? { onUpdate } : {})}
          onSaved={() => {
            setMessage({ tone: 'success', text: s.saved });
            router.refresh();
          }}
          {...(galleryForm?.error ? { galleryError: true } : {})}
        />
      )}

      <SourcesWizard
        t={t}
        open={wizard}
        options={options}
        onClose={() => setWizard(false)}
        {...(onPreview ? { onPreview } : {})}
        {...(onCreate ? { onCreate } : {})}
        onCreated={() => router.refresh()}
        {...(preview ? { gallery: preview } : {})}
      />
    </AdminShell>
  );
}
