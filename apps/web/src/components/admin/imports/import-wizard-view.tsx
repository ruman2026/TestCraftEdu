'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type {
  ImportCountsDTO,
  ImportDecisionValues,
  ImportFileErrorDTO,
  ImportMode,
  ImportProgressDTO,
  ImportRowDetailDTO,
} from '@/dto/admin/imports';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { CheckCircleIcon, ChevronRightIcon } from '@/components/ui/icons';
import { ErrorState } from '@/components/ui/messages';
import { RowDrawer, useRowDetail } from './row-drawer';
import { actionError, ActionChip, msgTitle, ProgressBar } from './chips';
import { Stepper, type WizardStep } from './stepper';

export type WizardPhase =
  'upload' | 'file-error' | 'validating' | 'review' | 'committing' | 'committed' | 'error';

export interface WizardPreview {
  /** Row id whose drawer (OV-04) is open. */
  openRowId?: string;
  drawerLoading?: boolean;
  drawerSaving?: boolean;
  drawerReasonError?: boolean;
  drawerFormError?: string;
  drawerDecision?: 'SAME_ADD_APPEARANCE' | 'VARIANT' | 'DIFFERENT';
  drawerReason?: string;
}

const STEP_OF: Record<WizardPhase, WizardStep> = {
  upload: 0,
  'file-error': 0,
  error: 0,
  validating: 1,
  review: 2,
  committing: 3,
  committed: 3,
};

const MODES: ImportMode[] = ['CREATE_ONLY', 'UPSERT'];

/** ADM-04: upload → check → review → save. One decision per screen, the next action is always the one big button. */
export function ImportWizardView({
  t,
  lang,
  user,
  nav,
  phase,
  offline: offlineProp,
  fileName,
  fileSizeLabel,
  alreadyImportedWhen,
  fileErrors = [],
  progress,
  counts,
  attentionRows = [],
  preview,
  referenceId,
  reportHref = '/admin/imports',
  signOutAction,
  onRetry,
  uploading,
  uploadError,
  commitError,
  loadRow,
  onValidate,
  onCommit,
  onDiscard,
  onSaveDecision,
}: {
  t: Dict;
  lang: Lang;
  user: ShellUser;
  nav: NavItem[];
  phase: WizardPhase;
  offline?: boolean;
  fileName?: string;
  fileSizeLabel?: string;
  alreadyImportedWhen?: string;
  fileErrors?: ImportFileErrorDTO[];
  progress?: ImportProgressDTO;
  counts?: ImportCountsDTO;
  attentionRows?: ImportRowDetailDTO[];
  preview?: WizardPreview;
  referenceId?: string;
  /** Where "see report" goes once the import is saved. */
  reportHref?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  uploading?: boolean;
  /** Code of the last failed upload (shown as a banner on the first step). */
  uploadError?: string;
  commitError?: string;
  loadRow?: (id: string) => Promise<ImportRowDetailDTO | null>;
  onValidate?: (file: File, mode: ImportMode) => void;
  onCommit?: () => void | Promise<void>;
  onDiscard?: () => void | Promise<void>;
  /** Returns an error code when the decision was refused. */
  onSaveDecision?: (rowId: string, v: ImportDecisionValues) => Promise<string | undefined>;
}) {
  const online = useOnline();
  const offline = offlineProp === true || !online;
  const [mode, setMode] = useState<ImportMode>('CREATE_ONLY');
  const [picked, setPicked] = useState<File | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(preview?.openRowId ?? null);
  const input = useRef<HTMLInputElement>(null);
  const n = (v: number) => formatCount(v, lang);

  const by = (k: keyof NonNullable<ImportCountsDTO['byAction']>) => counts?.byAction[k] ?? 0;
  const errors = by('ERROR');
  const held = attentionRows.filter(
    (r) => r.action === 'HELD_DUPLICATE' && r.decision === null,
  ).length;
  const decided = by('HELD_DUPLICATE') - held;
  const willSave = by('CREATE') + by('NEW_VERSION') + by('METADATA_ONLY') + decided;
  const detail = useRowDetail(openRow, attentionRows, loadRow);
  const row = detail.row;
  const [busy, setBusy] = useState<'commit' | 'discard' | null>(null);

  const shownName = picked?.name ?? fileName;
  const shownSize = picked ? `${Math.max(1, Math.round(picked.size / 1024))} KB` : fileSizeLabel;

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/imports"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[720px] flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Link href="/admin/imports" className="text-caption text-brand">
            {t.imports.report.back}
          </Link>
          <h1 className="text-title text-ink desktop:text-display">{t.imports.newTitle}</h1>
        </div>

        <Stepper t={t} lang={lang} current={STEP_OF[phase]} />
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {(phase === 'upload' || phase === 'file-error') && (
          <section className="flex flex-col gap-5" aria-label={t.imports.steps.file}>
            {uploadError && <Banner tone="error">{actionError(t, uploadError)}</Banner>}
            {phase === 'file-error' && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-control bg-danger-tint px-4 py-3"
              >
                <p className="text-section text-danger-text">{t.imports.fileError.title}</p>
                <ul className="flex flex-col gap-1 text-ui text-danger-text">
                  {fileErrors.map((e) => (
                    <li key={e.code}>
                      {(t.imports.fileError as Record<string, string>)[e.code] ?? e.message}{' '}
                      <span className="num text-caption">({e.code})</span>
                    </li>
                  ))}
                </ul>
                <p className="text-ui text-ink">{t.imports.fileError.fix}</p>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <input
                ref={input}
                type="file"
                accept=".json,.zip,application/json,application/zip"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => setPicked(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => input.current?.click()}
                className={cn(
                  'flex min-h-40 w-full flex-col items-center justify-center gap-1 rounded-control border-[1.5px] border-dashed px-4 py-6 text-center',
                  shownName
                    ? 'border-brand bg-brand-tint'
                    : 'border-control bg-surface hover:bg-tint',
                )}
              >
                {shownName ? (
                  <>
                    <span className="text-caption text-ink-muted">{t.imports.upload.picked}</span>
                    <span className="num max-w-full break-all text-section text-ink">
                      {shownName}
                    </span>
                    {shownSize && (
                      <span className="num text-caption text-ink-muted">{shownSize}</span>
                    )}
                    <span className="mt-2 text-ui text-brand">{t.imports.upload.change}</span>
                  </>
                ) : (
                  <>
                    <span className="text-section text-ink">{t.imports.upload.choose}</span>
                    <span className="text-ui text-ink-muted">{t.imports.upload.drop}</span>
                    <span className="text-caption text-ink-subtle">{t.imports.upload.hint}</span>
                  </>
                )}
              </button>
              {alreadyImportedWhen && shownName && (
                <Banner tone="info">
                  {fmt(t.imports.upload.same, { when: alreadyImportedWhen })}
                </Banner>
              )}
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-ui text-ink">{t.imports.modeLabel}</legend>
              {MODES.map((m) => (
                <label
                  key={m}
                  className={cn(
                    'flex min-h-12 cursor-pointer items-start gap-3 rounded-control border-[1.5px] px-3 py-3',
                    mode === m ? 'border-brand bg-brand-tint' : 'border-control bg-surface',
                  )}
                >
                  <input
                    type="radio"
                    name="mode"
                    value={m}
                    checked={mode === m}
                    onChange={() => setMode(m)}
                    className="mt-1 size-4 accent-[var(--color-brand)]"
                  />
                  <span className="flex flex-col">
                    <span className="text-ui text-ink">{t.imports.modes[m]}</span>
                    <span className="text-caption text-ink-muted">{t.imports.modeHelp[m]}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div>
              <Button
                disabled={offline || !shownName || (!picked && !onValidate)}
                loading={uploading}
                loadingLabel={t.common.working}
                onClick={() => picked && onValidate?.(picked, mode)}
              >
                {t.imports.upload.validate}
              </Button>
            </div>
          </section>
        )}

        {alreadyImportedWhen && (phase === 'validating' || phase === 'review') && (
          <Banner tone="info">{fmt(t.imports.upload.same, { when: alreadyImportedWhen })}</Banner>
        )}

        {phase === 'error' && (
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

        {(phase === 'validating' || phase === 'committing') && (
          <section
            role="status"
            aria-live="polite"
            className="flex flex-col gap-3 rounded-control border border-hairline bg-surface p-4"
          >
            <h2 className="text-section text-ink">
              {phase === 'validating' ? t.imports.validating.title : t.imports.committing.title}
            </h2>
            {shownName && <p className="num break-all text-caption text-ink-muted">{shownName}</p>}
            <ProgressBar
              done={progress?.done ?? 0}
              total={progress?.total ?? 0}
              label={
                phase === 'validating' ? t.imports.validating.title : t.imports.committing.title
              }
            />
            {(progress?.total ?? 0) > 0 && (
              <p className="num text-ui text-ink">
                {fmt(
                  phase === 'validating'
                    ? t.imports.validating.progress
                    : t.imports.committing.progress,
                  { done: n(progress?.done ?? 0), total: n(progress?.total ?? 0) },
                )}
              </p>
            )}
            <p className="text-caption text-ink-muted">
              {phase === 'validating' ? t.imports.validating.note : t.imports.committing.note}
            </p>
          </section>
        )}

        {phase === 'review' && counts && (
          <section className="flex flex-col gap-5" aria-label={t.imports.steps.review}>
            <div className="flex flex-col gap-3 rounded-control border border-hairline bg-surface p-4">
              <h2 className="text-section text-ink">{t.imports.review.title}</h2>
              {shownName && (
                <p className="num break-all text-caption text-ink-muted">{shownName}</p>
              )}
              <p className="text-title text-ink">
                {willSave > 0
                  ? fmt(t.imports.review.willSave, { n: n(willSave) })
                  : t.imports.review.nothingToSave}
              </p>
              <ul className="flex flex-wrap gap-2">
                {(
                  [
                    'CREATE',
                    'NEW_VERSION',
                    'SKIP_IDENTICAL',
                    'METADATA_ONLY',
                    'ERROR',
                    'HELD_DUPLICATE',
                  ] as const
                )
                  .filter((a) => by(a) > 0)
                  .map((a) => (
                    <li key={a} className="inline-flex items-center gap-1">
                      <ActionChip t={t} action={a} />
                      <span className="num text-ui text-ink">{n(by(a))}</span>
                    </li>
                  ))}
              </ul>
              {errors > 0 && (
                <p className="text-ui text-ink-muted">
                  {fmt(t.imports.review.errorsNote, { n: n(errors) })}
                </p>
              )}
              {held > 0 && (
                <p className="text-ui text-ink-muted">
                  {fmt(t.imports.review.heldNote, { n: n(held) })}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="text-section text-ink">{t.imports.review.attention}</h2>
              {attentionRows.length === 0 ? (
                <p className="text-ui text-ink-muted">{t.imports.review.allGood}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {attentionRows.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setOpenRow(r.id)}
                        className="flex min-h-12 w-full items-center gap-3 rounded-control border border-hairline bg-surface px-3 py-2 text-start hover:bg-tint"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-ui text-ink">
                              {fmt(t.imports.review.row, { n: n(r.position) })}
                            </span>
                            <ActionChip t={t} action={r.action} />
                            {r.decision && (
                              <span className="text-caption text-ink-muted">
                                {t.imports.decisionShort[r.decision]}
                              </span>
                            )}
                          </span>
                          <span lang="bn" className="text-ui text-ink-muted">
                            {r.messages[0] ? msgTitle(t, r.messages[0]) : ''}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-ui text-brand">
                          {t.imports.review.look}
                          <ChevronRightIcon size={16} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-2 tablet:flex-row">
              {commitError && <Banner tone="error">{actionError(t, commitError)}</Banner>}
              <Button
                disabled={offline || willSave === 0 || busy === 'discard'}
                loading={busy === 'commit'}
                loadingLabel={t.common.working}
                onClick={async () => {
                  setBusy('commit');
                  try {
                    await onCommit?.();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {t.imports.review.commit}
              </Button>
              <Button
                variant="secondary"
                disabled={offline || busy === 'commit'}
                loading={busy === 'discard'}
                loadingLabel={t.common.working}
                onClick={async () => {
                  setBusy('discard');
                  try {
                    await onDiscard?.();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {t.imports.review.discard}
              </Button>
            </div>
          </section>
        )}

        {phase === 'committed' && counts && (
          <section
            role="status"
            className="flex flex-col gap-3 rounded-control border border-hairline bg-surface p-4"
          >
            <h2 className="flex items-center gap-2 text-section text-success-text">
              <CheckCircleIcon size={20} />
              {t.imports.committed.title}
            </h2>
            <p className="text-ui text-ink">
              {fmt(t.imports.committed.body, {
                n: n(by('CREATE') + by('NEW_VERSION') + by('METADATA_ONLY')),
              })}
            </p>
            <div className="flex flex-col gap-2 tablet:flex-row">
              <Link href={reportHref} className={buttonClass('primary')}>
                {t.imports.committed.report}
              </Link>
              <Link href="/admin/imports/new" className={buttonClass('secondary')}>
                {t.imports.committed.another}
              </Link>
            </div>
          </section>
        )}
      </div>

      {row && (
        <RowDrawer
          key={row.id}
          t={t}
          lang={lang}
          row={row}
          canDecide={phase === 'review'}
          offline={offline}
          loading={preview?.drawerLoading || detail.loading}
          saving={preview?.drawerSaving}
          initialDecision={preview?.drawerDecision}
          initialReason={preview?.drawerReason}
          initialReasonError={preview?.drawerReasonError}
          formError={preview?.drawerFormError}
          onClose={() => setOpenRow(null)}
          onSave={async (v) => {
            const code = await onSaveDecision?.(row.id, v);
            if (code) return code;
            setOpenRow(null);
            return undefined;
          }}
        />
      )}
    </AdminShell>
  );
}
