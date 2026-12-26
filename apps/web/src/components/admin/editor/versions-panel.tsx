'use client';

import { useState } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type { EditorDTO, VersionDiffDTO, VersionDiffFieldDTO } from '@/dto/admin/editor';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { KeyChangeDialog, SaveDialog, type SaveChoice } from './save-dialogs';
import type { CompareResponse, EditorResult } from './types';

function Words({ words, mark }: { words: VersionDiffFieldDTO['a']; mark: string }) {
  return (
    <p className="whitespace-pre-wrap text-ui text-ink">
      {words.map((w, i) =>
        w.changed ? (
          <mark key={i} className={mark}>
            {w.text}
          </mark>
        ) : (
          <span key={i}>{w.text}</span>
        ),
      )}
    </p>
  );
}

/** A field key from the diff/duplicate read models (`stem`, `option:2`, `sub:KA`, …) as a reader-facing label. */
export function fieldLabel(t: Dict, label: string): string {
  const f = t.contentAdmin.editor.versions.field;
  const opt = /^option:(\d+)$/.exec(label);
  if (opt) return fmt(f.option, { n: opt[1] ?? '' });
  const sub = /^sub:(\w+)$/.exec(label);
  if (sub) return fmt(f.sub, { label: t.questions.preview.cq[(sub[1] ?? 'KA') as 'KA'] });
  const ans = /^answer:(\w+)$/.exec(label);
  if (ans) return fmt(f.answer, { label: t.questions.preview.cq[(ans[1] ?? 'KA') as 'KA'] });
  const ex = /^explanation:(concept|reasoning|misconception)$/.exec(label);
  if (ex) return f[(ex[1] ?? 'concept') as 'concept'];
  return label === 'stem' ? f.stem : label;
}

/** OV-23 comparison: before on the left, after on the right, changed words marked on both sides. */
export function DiffView({ t, diff }: { t: Dict; diff: VersionDiffDTO }) {
  const v = t.contentAdmin.editor.versions;
  const changed = diff.fields.filter((f) => !f.same);
  return (
    <div className="flex flex-col gap-3" data-testid="version-diff">
      {diff.answerKeyChanged && <Banner tone="warning">{v.keyChanged}</Banner>}
      {changed.length === 0 ? (
        <p className="text-ui text-ink-muted">{v.same}</p>
      ) : (
        changed.map((f) => (
          <section
            key={f.label}
            className="flex flex-col gap-2 rounded-control border border-hairline p-3"
          >
            <h3 className="text-ui text-ink">{fieldLabel(t, f.label)}</h3>
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
              <div>
                <p className="text-caption text-ink-muted">{v.before}</p>
                <Words words={f.a} mark="bg-danger-tint text-danger-text" />
              </div>
              <div>
                <p className="text-caption text-ink-muted">{v.after}</p>
                <Words words={f.b} mark="bg-success-tint text-success-text" />
              </div>
            </div>
          </section>
        ))
      )}
    </div>
  );
}

/**
 * OV-23 version history: list, compare with the current version, restore as a NEW version (history stays linear and
 * never changes). Restoring a version with another correct answer asks the OV-22 confirmation like any edit.
 */
export function VersionsPanel({
  t,
  publicCode,
  versions,
  latestVersionNo,
  canEdit,
  onCompare,
  onRestore,
  onDone,
  preview,
}: {
  t: Dict;
  publicCode: string;
  versions: EditorDTO['versions'];
  latestVersionNo: number;
  canEdit: boolean;
  onCompare?: (input: { publicCode: string; from: number; to: number }) => Promise<CompareResponse>;
  onRestore?: (input: Record<string, unknown>) => Promise<EditorResult>;
  /** Called with a message after a restore; the page reloads its data. */
  onDone?: (message: string) => void;
  /** Gallery only: open the comparison or the restore sheet on first render. */
  preview?: { diff?: { from: number; diff: VersionDiffDTO }; restore?: number; keyImpact?: number };
}) {
  const v = t.contentAdmin.editor.versions;
  const current = versions.find((x) => x.isCurrent)?.versionNo ?? latestVersionNo;
  const [diff, setDiff] = useState<
    | null
    | { state: 'loading' }
    | { state: 'error' }
    | { state: 'ready'; diff: VersionDiffDTO; from: number }
  >(preview?.diff ? { state: 'ready', diff: preview.diff.diff, from: preview.diff.from } : null);
  const [restore, setRestore] = useState<number | null>(preview?.restore ?? null);
  const [pending, setPending] = useState<SaveChoice | null>(
    preview?.keyImpact !== undefined ? { kind: 'OTHER', note: '', closeReports: false } : null,
  );
  const [impact, setImpact] = useState<number | null>(preview?.keyImpact ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function compare(from: number) {
    setDiff({ state: 'loading' });
    try {
      const r = await onCompare?.({ publicCode, from, to: current });
      setDiff(r?.ok ? { state: 'ready', diff: r.diff, from } : { state: 'error' });
    } catch {
      setDiff({ state: 'error' });
    }
  }

  async function run(choice: SaveChoice, confirmKey: boolean) {
    if (restore === null || !onRestore) return;
    setBusy(true);
    setError(null);
    try {
      const r = await onRestore({
        publicCode,
        versionNo: restore,
        changeKind: choice.kind,
        changeNote: choice.note,
        expectedVersionNo: latestVersionNo,
        ...(confirmKey ? { confirmAnswerKeyChange: true } : {}),
      });
      if (r.ok) {
        setRestore(null);
        setPending(null);
        setImpact(null);
        onDone?.(fmt(t.contentAdmin.editor.save.saved, { n: String(r.versionNo ?? '') }));
      } else if (r.error === 'answer_key_changed') {
        setPending(choice);
        setImpact(r.impact ?? 0);
      } else {
        setImpact(null);
        setError(
          r.error === 'version_conflict'
            ? t.contentAdmin.editor.save.conflict
            : r.error === 'forbidden'
              ? t.contentAdmin.editor.save.forbidden
              : t.contentAdmin.editor.save.failed,
        );
      }
    } catch {
      setError(t.contentAdmin.editor.save.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={v.title} className="flex flex-col gap-3">
      <h2 className="text-ui text-ink">{v.title}</h2>
      <ol className="flex flex-col divide-y divide-hairline border-y border-hairline">
        {versions.map((x) => (
          <li
            key={x.versionNo}
            className="flex flex-col gap-2 py-3 tablet:flex-row tablet:items-center"
          >
            <div className="min-w-0 flex-1">
              <p className="text-ui text-ink">
                <span className="num">v{x.versionNo}</span>{' '}
                {x.isCurrent && (
                  <span className="rounded-pill bg-brand-tint px-2 py-0.5 text-caption text-brand">
                    {v.current}
                  </span>
                )}{' '}
                <span className="text-ink-muted">
                  {v.kind[x.changeKind as keyof typeof v.kind] ?? x.changeKind} ·{' '}
                  {fmt(v.by, { name: x.authorName })}
                </span>
              </p>
              {x.changeNote && <p className="text-caption text-ink-muted">{x.changeNote}</p>}
              <p className="num text-caption text-ink-subtle">{x.createdAt.slice(0, 10)}</p>
            </div>
            {!x.isCurrent && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={!onCompare}
                  onClick={() => void compare(x.versionNo)}
                >
                  {v.compare}
                </Button>
                {canEdit && (
                  <Button
                    variant="secondary"
                    disabled={!onRestore}
                    onClick={() => {
                      setError(null);
                      setRestore(x.versionNo);
                    }}
                  >
                    {v.restore}
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      <Dialog
        open={diff !== null}
        onClose={() => setDiff(null)}
        xwide
        title={
          diff?.state === 'ready'
            ? fmt(v.diffTitle, { a: String(diff.from), b: String(current) })
            : v.compare
        }
      >
        {diff?.state === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <Skeleton className="h-24" />
          </DelayedSkeleton>
        )}
        {diff?.state === 'error' && <Banner tone="error">{v.failed}</Banner>}
        {diff?.state === 'ready' && <DiffView t={t} diff={diff.diff} />}
      </Dialog>

      <SaveDialog
        t={t}
        open={restore !== null && impact === null}
        live
        openReports={null}
        busy={busy}
        error={error}
        title={restore !== null ? fmt(v.restoreTitle, { n: String(restore) }) : v.restore}
        onClose={() => {
          setRestore(null);
          setError(null);
        }}
        onConfirm={(c) => void run(c, false)}
      />
      <KeyChangeDialog
        t={t}
        open={impact !== null}
        impact={impact ?? 0}
        busy={busy}
        error={error}
        onBack={() => {
          setImpact(null);
          setPending(null);
          setError(null);
        }}
        onConfirm={() => pending && void run(pending, true)}
      />
    </section>
  );
}
