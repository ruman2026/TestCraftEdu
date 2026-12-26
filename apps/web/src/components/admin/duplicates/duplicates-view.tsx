'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import type { DuplicatePairDTO, PairSideDTO } from '@/lib/questions/duplicates';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { QuestionStatusChip } from '@/components/admin/questions/badges';
import { fieldLabel } from '@/components/admin/editor/versions-panel';

export type DuplicatesStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';
export type VariantChoice =
  'EXACT_REPEAT' | 'REWORDED' | 'OPTIONS_CHANGED' | 'NUMBERS_CHANGED' | 'CONCEPT_SAME';
export type DuplicateDecision =
  | { decision: 'DISMISS'; pairId: string }
  | { decision: 'VARIANT'; pairId: string; variantType: VariantChoice }
  | { decision: 'MERGE'; pairId: string; keep: 'A' | 'B' };
export type DuplicateOutcome =
  { ok: true; decision: 'MERGE' | 'VARIANT' | 'DISMISS' } | { ok: false; error: string };

const VARIANTS: VariantChoice[] = [
  'EXACT_REPEAT',
  'REWORDED',
  'OPTIONS_CHANGED',
  'NUMBERS_CHANGED',
  'CONCEPT_SAME',
];

function Side({ t, side, pairId }: { t: Dict; side: PairSideDTO; pairId: string }) {
  const d = t.contentAdmin.duplicates;
  return (
    <section
      aria-label={`${side.side === 'A' ? d.left : d.right} ${side.publicCode}`}
      className="flex min-w-0 flex-col gap-2 rounded-control border border-hairline p-3"
      data-testid={`pair-${pairId}-${side.side}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="num text-ui text-ink">{side.publicCode}</span>
        <QuestionStatusChip t={t} status={side.status as 'DRAFT'} />
        <span className="num text-caption text-ink-muted">v{side.versionNo}</span>
      </div>
      <div lang={side.language === 'BN' ? 'bn' : 'en'} className="flex flex-col gap-2">
        {side.fields.map((f) => (
          <div key={f.label}>
            <p className="text-caption text-ink-muted">{fieldLabel(t, f.label)}</p>
            <p className="whitespace-pre-wrap text-ui text-ink">
              {f.segs.map((s, i) =>
                s.changed ? (
                  <mark key={i} className="bg-warning-tint text-warning-text">
                    {s.text}
                  </mark>
                ) : (
                  <span key={i}>{s.text}</span>
                ),
              )}
            </p>
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption text-ink-muted">
        <dt>{d.chapters}</dt>
        <dd className="text-ink">
          {side.chapters.length > 0 ? side.chapters.join(' · ') : d.none}
        </dd>
        <dt>{d.appearances}</dt>
        <dd className="text-ink">
          {side.appearances.length > 0 ? side.appearances.join(' · ') : d.none}
        </dd>
        <dt>{d.family}</dt>
        <dd className="num text-ink">{side.familyKey ?? d.none}</dd>
      </dl>
      {side.examRefs > 0 && (
        <p className="text-caption text-warning-text">
          {fmt(d.inExams, { n: String(side.examRefs) })}
        </p>
      )}
      <Link href={`/admin/questions/${side.publicCode}`} className="text-ui text-brand underline">
        {d.open}
      </Link>
    </section>
  );
}

type Panel = null | { kind: 'merge' | 'variant'; pair: DuplicatePairDTO };

/**
 * ADM-12 duplicate review queue (PRD J.7): each open pair side by side with the changed words marked, and three
 * decisions: Same (merge, Content Admin only), Variant (link as a family), Different (never suggested again).
 */
export function DuplicatesView({
  t,
  user,
  nav,
  status,
  pairs,
  openCount,
  canMerge,
  moreHref,
  referenceId,
  signOutAction,
  onRetry,
  onResolve,
  preview,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: DuplicatesStatus;
  pairs: DuplicatePairDTO[];
  openCount: number;
  /** `question.manage`: only the Content Admin tier can merge (PRD J.7). */
  canMerge: boolean;
  moreHref?: string | null;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  onResolve?: (d: DuplicateDecision) => Promise<DuplicateOutcome>;
  /** Gallery only: open the merge or the variant sheet on the first pair. */
  preview?: { panel?: 'merge' | 'variant'; pair?: number };
}) {
  const d = t.contentAdmin.duplicates;
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const [panel, setPanel] = useState<Panel>(() => {
    const first = pairs[preview?.pair ?? 0];
    return preview?.panel && first ? { kind: preview.panel, pair: first } : null;
  });
  const [keep, setKeep] = useState<'A' | 'B'>('A');
  const [variant, setVariant] = useState<VariantChoice>('REWORDED');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const shown = pairs.filter((p) => !gone.has(p.id));
  const showRows = status === 'success' || status === 'offline';

  async function resolve(decision: DuplicateDecision) {
    if (!onResolve || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await onResolve(decision);
      if (r.ok) {
        setMessage({ tone: 'success', text: d.done[r.decision] });
        setGone((prev) => new Set([...prev, decision.pairId]));
        setPanel(null);
      } else {
        const known = r.error as keyof typeof d.error;
        const text =
          d.error[known] ??
          d.merge.blocked[r.error as keyof typeof d.merge.blocked] ??
          d.error.failed;
        setMessage({ tone: 'error', text });
        setPanel(null);
      }
    } catch {
      setMessage({ tone: 'error', text: d.error.failed });
      setPanel(null);
    } finally {
      setBusy(false);
    }
  }

  const blockedText = (p: DuplicatePairDTO): string | null =>
    p.mergeBlocked === 'none'
      ? null
      : d.merge.blocked[
          p.mergeBlocked === 'exam_references_both' ? 'exam_references_both' : p.mergeBlocked
        ];

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/duplicates"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1180px] flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-title text-ink desktop:text-display">{d.title}</h1>
          {showRows && openCount > 0 && (
            <span className="num text-ui text-ink-muted">
              {fmt(d.count, { n: String(openCount) })}
            </span>
          )}
        </div>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {message && <Banner tone={message.tone}>{message.text}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-48" />
              <Skeleton className="h-48" />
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
        {(status === 'empty' || (showRows && shown.length === 0)) && (
          <EmptyState message={d.empty} />
        )}

        {showRows &&
          shown.map((p) => (
            <article
              key={p.id}
              aria-label={`${p.a.publicCode} / ${p.b.publicCode}`}
              className="flex flex-col gap-3 rounded-control border border-hairline bg-surface p-3"
              data-testid="duplicate-pair"
            >
              <p className="text-caption text-ink-muted">
                <span className="num">
                  {fmt(d.similarity, { n: `${Math.round(p.similarity * 100)}%` })}
                </span>{' '}
                · {d.source[p.source]}
              </p>
              <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
                <Side t={t} side={p.a} pairId={p.id} />
                <Side t={t} side={p.b} pairId={p.id} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={
                    busy ||
                    !onResolve ||
                    !canMerge ||
                    p.mergeBlocked === 'type_mismatch' ||
                    p.mergeBlocked === 'stimulus_member'
                  }
                  onClick={() => {
                    setKeep('A');
                    setPanel({ kind: 'merge', pair: p });
                  }}
                >
                  {d.same}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy || !onResolve}
                  onClick={() => {
                    setVariant('REWORDED');
                    setPanel({ kind: 'variant', pair: p });
                  }}
                >
                  {d.variant}
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy || !onResolve}
                  onClick={() => void resolve({ decision: 'DISMISS', pairId: p.id })}
                >
                  {d.different}
                </Button>
              </div>
              <p className="text-caption text-ink-muted">
                {!canMerge ? d.merge.onlyAdmin : (blockedText(p) ?? d.differentHint)}
              </p>
            </article>
          ))}

        {showRows && moreHref && (
          <div>
            <Link href={moreHref} className={buttonClass('secondary')}>
              {d.more}
            </Link>
          </div>
        )}
      </div>

      <Dialog
        open={panel?.kind === 'merge'}
        onClose={() => setPanel(null)}
        title={d.merge.title}
        wide
      >
        {panel?.kind === 'merge' && (
          <div className="flex flex-col gap-4">
            <SelectField
              label={d.merge.keep}
              value={keep}
              onChange={(e) => setKeep(e.target.value === 'B' ? 'B' : 'A')}
              options={[
                { value: 'A', label: fmt(d.merge.keepOption, { code: panel.pair.a.publicCode }) },
                { value: 'B', label: fmt(d.merge.keepOption, { code: panel.pair.b.publicCode }) },
              ]}
            />
            <p className="text-ui text-ink-muted">{d.merge.effects}</p>
            {blockedText(panel.pair) && <Banner tone="warning">{blockedText(panel.pair)}</Banner>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setPanel(null)}>
                {t.common.cancel}
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => void resolve({ decision: 'MERGE', pairId: panel.pair.id, keep })}
              >
                {d.merge.confirm}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={panel?.kind === 'variant'}
        onClose={() => setPanel(null)}
        title={d.variantDialog.title}
        wide
      >
        {panel?.kind === 'variant' && (
          <div className="flex flex-col gap-4">
            <p className="text-ui text-ink-muted">{d.variantDialog.body}</p>
            <SelectField
              label={t.contentAdmin.editor.family.variantType}
              value={variant}
              onChange={(e) => setVariant(VARIANTS.find((v) => v === e.target.value) ?? 'REWORDED')}
              options={VARIANTS.map((v) => ({
                value: v,
                label: t.contentAdmin.editor.family.type[v],
              }))}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setPanel(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={busy}
                onClick={() =>
                  void resolve({ decision: 'VARIANT', pairId: panel.pair.id, variantType: variant })
                }
              >
                {d.variantDialog.confirm}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminShell>
  );
}
