'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type { ImportDecision, ImportDecisionValues, ImportRowDetailDTO } from '@/dto/admin/imports';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Drawer } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import { actionError, ActionChip, msgTitle } from './chips';

const DECISIONS: ImportDecision[] = ['SAME_ADD_APPEARANCE', 'VARIANT', 'DIFFERENT'];

/**
 * OV-04: one import row. Errors are read-only (fix the file, upload again). A held duplicate asks one
 * question with the safe answer first; "আলাদা" needs a reason (the database enforces it too).
 */
export function RowDrawer({
  t,
  lang,
  row,
  canDecide,
  offline,
  loading,
  saving,
  initialDecision,
  initialReason,
  initialReasonError,
  formError,
  onSave,
  onClose,
}: {
  t: Dict;
  lang: Lang;
  row: ImportRowDetailDTO;
  /** False once the batch is no longer waiting for decisions. */
  canDecide: boolean;
  offline: boolean;
  loading?: boolean;
  saving?: boolean;
  initialDecision?: ImportDecision;
  initialReason?: string;
  initialReasonError?: boolean;
  formError?: string;
  /** Return an error code to keep the drawer open and say what went wrong. */
  onSave?: (
    v: ImportDecisionValues,
  ) => void | string | undefined | Promise<void | string | undefined>;
  onClose: () => void;
}) {
  const held = row.action === 'HELD_DUPLICATE';
  const [decision, setDecision] = useState<ImportDecision>(
    initialDecision ?? row.decision ?? 'SAME_ADD_APPEARANCE',
  );
  const [reason, setReason] = useState(initialReason ?? '');
  const [reasonError, setReasonError] = useState(initialReasonError ?? false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const showSaving = saving || busy;
  const interactive = held && canDecide;

  async function save() {
    if (decision === 'DIFFERENT' && reason.trim() === '') {
      setReasonError(true);
      return;
    }
    setBusy(true);
    try {
      const code = await onSave?.({
        decision,
        reason: decision === 'DIFFERENT' ? reason.trim() : '',
      });
      setSaveError(code ? actionError(t, code) : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Drawer
      open
      wide
      onRequestClose={onClose}
      title={fmt(t.imports.drawer.title, { n: formatCount(row.position, lang) })}
      closeLabel={t.common.close}
      footer={
        interactive ? (
          <>
            <Button
              loading={showSaving}
              loadingLabel={t.imports.drawer.saving}
              disabled={offline || loading}
              onClick={() => void save()}
            >
              {t.imports.drawer.save}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              {t.common.cancel}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            {t.common.close}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-5">
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {(formError ?? saveError) && <Banner tone="error">{formError ?? saveError}</Banner>}

        <div className="flex flex-wrap items-center gap-2">
          <ActionChip t={t} action={row.action} />
          <span className="num text-caption text-ink-subtle">{row.importKey}</span>
          {row.questionCode && (
            <Link
              href={`/admin/questions/${row.questionCode}`}
              className="inline-flex min-h-11 items-center text-ui text-brand underline"
            >
              {fmt(t.imports.drawer.openQuestion, { code: row.questionCode })}
            </Link>
          )}
        </div>

        {loading ? (
          <div role="status" aria-busy="true" className="flex flex-col gap-3">
            <span className="sr-only">{t.imports.drawer.loading}</span>
            <Skeleton className="h-6" />
            <Skeleton className="h-20" />
            <Skeleton className="h-12" />
          </div>
        ) : (
          <>
            {row.messages.length > 0 && (
              <section aria-labelledby="ov04-messages" className="flex flex-col gap-2">
                <h3 id="ov04-messages" className="text-ui text-ink">
                  {t.imports.drawer.messages}
                </h3>
                <ul className="flex flex-col gap-2">
                  {row.messages.map((m, i) => (
                    <li
                      key={`${m.code}-${i}`}
                      className={cn(
                        'rounded-control px-3 py-2 text-ui',
                        m.level === 'ERROR'
                          ? 'bg-danger-tint text-danger-text'
                          : 'bg-warning-tint text-warning-text',
                      )}
                    >
                      <p>{msgTitle(t, m)}</p>
                      <p className="mt-1 flex flex-wrap gap-x-3 text-caption">
                        {m.field && (
                          <span>
                            {t.imports.report.field}: <span className="num">{m.field}</span>
                          </span>
                        )}
                        <span className="num">{m.code}</span>
                        {msgTitle(t, m) !== m.message && (
                          <span lang="en" className="min-w-0 break-words">
                            {m.message}
                          </span>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(row.stemText !== '' || row.optionTexts.length > 0) && (
              <section aria-labelledby="ov04-q" className="flex flex-col gap-2">
                <h3 id="ov04-q" className="text-ui text-ink">
                  {t.imports.drawer.question}
                </h3>
                <QuestionBox t={t} lang={lang} stem={row.stemText} options={row.optionTexts} />
              </section>
            )}

            {held && row.heldAgainst && (
              <section aria-labelledby="ov04-existing" className="flex flex-col gap-2">
                <h3 id="ov04-existing" className="text-ui text-ink">
                  {t.imports.drawer.existing}{' '}
                  <span className="num text-caption text-ink-subtle">
                    {row.heldAgainst.publicCode}
                  </span>
                </h3>
                <div
                  lang="bn"
                  className="rounded-control border border-hairline bg-tint px-3 py-2 text-ui text-ink"
                >
                  {row.heldAgainst.stemText}
                </div>
              </section>
            )}

            {held && (
              <fieldset className="flex flex-col gap-2" disabled={!interactive || offline}>
                <legend className="mb-1 text-ui text-ink">{t.imports.drawer.compare}</legend>
                {DECISIONS.map((d) => (
                  <label
                    key={d}
                    className={cn(
                      'flex min-h-12 cursor-pointer items-start gap-3 rounded-control border-[1.5px] px-3 py-3',
                      decision === d ? 'border-brand bg-brand-tint' : 'border-control bg-surface',
                    )}
                  >
                    <input
                      type="radio"
                      name="decision"
                      value={d}
                      checked={decision === d}
                      onChange={() => setDecision(d)}
                      className="mt-1 size-4 accent-[var(--color-brand)]"
                    />
                    <span className="flex flex-col">
                      <span className="text-ui text-ink">{t.imports.decisions[d]}</span>
                      <span className="text-caption text-ink-muted">
                        {t.imports.decisionHelp[d]}
                      </span>
                    </span>
                  </label>
                ))}
                {decision === 'DIFFERENT' && (
                  <TextField
                    label={t.imports.drawer.reasonLabel}
                    helper={t.imports.drawer.reasonHelp}
                    value={reason}
                    error={reasonError ? t.imports.drawer.reasonRequired : undefined}
                    onChange={(e) => {
                      setReason(e.target.value);
                      if (e.target.value.trim() !== '') setReasonError(false);
                    }}
                  />
                )}
              </fieldset>
            )}

            {row.action === 'ERROR' && (
              <p className="text-ui text-ink-muted">{t.imports.drawer.readOnlyError}</p>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}

/** Plain-text preview of the question as the file states it (the full KaTeX render comes with the live page). */
function QuestionBox({
  t,
  lang,
  stem,
  options,
}: {
  t: Dict;
  lang: Lang;
  stem: string;
  options: string[];
}) {
  return (
    <div className="flex flex-col gap-3 rounded-control border border-hairline bg-surface px-3 py-3">
      <p lang="bn" className="text-ui text-ink">
        {stem}
      </p>
      {options.length > 0 && (
        <ol className="flex flex-col gap-1">
          {options.map((o, i) => (
            <li key={i} lang="bn" className="flex gap-2 text-ui text-ink">
              <span
                className="num w-5 shrink-0 text-ink-subtle"
                aria-label={fmt(t.imports.drawer.optionN, { n: formatCount(i + 1, lang) })}
              >
                {formatCount(i + 1, lang)}.
              </span>
              <span className="min-w-0">{o}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * The drawer's row: given directly (previews, tests) or fetched on open. The list rows carry no question text,
 * so the real pages load it here and the drawer shows its loading state until it arrives.
 */
export function useRowDetail(
  openId: string | null,
  known: readonly ImportRowDetailDTO[],
  loadRow?: (id: string) => Promise<ImportRowDetailDTO | null>,
): { row: ImportRowDetailDTO | undefined; loading: boolean; failed: boolean } {
  const [fetched, setFetched] = useState<{ id: string; row: ImportRowDetailDTO | null } | null>(
    null,
  );
  useEffect(() => {
    if (!openId || !loadRow) return;
    let live = true;
    loadRow(openId)
      .then((row) => live && setFetched({ id: openId, row }))
      .catch(() => live && setFetched({ id: openId, row: null }));
    return () => {
      live = false;
    };
  }, [openId, loadRow]);
  const base = known.find((r) => r.id === openId);
  if (!openId) return { row: undefined, loading: false, failed: false };
  if (!loadRow) return { row: base, loading: false, failed: false };
  const got = fetched?.id === openId ? fetched : null;
  return {
    row: got?.row ?? base,
    loading: got === null && base !== undefined,
    failed: got !== null && got.row === null,
  };
}
