'use client';

import { useEffect, useState } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type {
  ArchiveImpactDTO,
  ExamBodyActions,
  ExamBodyDTO,
  ExamBodyFormValues,
  FieldKey,
} from '@/dto/admin/academic';
import type { NavItem } from '@/lib/admin-nav';
import { safe } from '@/lib/academic/safe';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { PlusIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { ArchiveImpactDialog, useImpact, type ImpactState } from './archive-impact-dialog';
import { EMPTY_BODY_FORM, ExamBodyDrawer } from './exam-body-drawer';
import { StatusBadge } from './status-badge';

export type ExamBodiesStatus = 'success' | 'loading' | 'error' | 'offline';

type Overlay =
  | { type: 'form'; mode: 'create' }
  | { type: 'form'; mode: 'edit'; id: string }
  | { type: 'archive'; id: string }
  | null;

export interface BodiesPreview {
  overlay?: Overlay;
  drawerErrors?: Partial<Record<FieldKey, string>>;
  drawerFormError?: string;
  drawerSaving?: boolean;
  impact?: ImpactState;
}

const toForm = (b: ExamBodyDTO): ExamBodyFormValues => ({
  type: b.type,
  code: b.code,
  slug: b.slug,
  nameBn: b.nameBn,
  nameEn: b.nameEn,
  status: b.status,
});

/** ADM-03 (P1-S3): boards and universities. Table from tablet up, two-line list on a phone. */
export function ExamBodiesView({
  t,
  lang,
  user,
  nav,
  status,
  bodies: initialBodies,
  actions,
  referenceId,
  preview,
  signOutAction,
  onRetry,
}: {
  t: Dict;
  lang: Lang;
  user: ShellUser;
  nav: NavItem[];
  status: ExamBodiesStatus;
  bodies: ExamBodyDTO[];
  actions?: ExamBodyActions;
  referenceId?: string;
  preview?: BodiesPreview;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
}) {
  const [bodies, setBodies] = useState(initialBodies);
  // After a server action revalidates the page, new props arrive: the server is the truth.
  useEffect(() => setBodies(initialBodies), [initialBodies]);
  const online = useOnline();
  const [overlay, setOverlay] = useState<Overlay>(preview?.overlay ?? null);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const offline = status === 'offline' || !online;

  const editing =
    overlay?.type === 'form' && overlay.mode === 'edit'
      ? bodies.find((b) => b.id === overlay.id)
      : undefined;
  const archiving =
    overlay?.type === 'archive' ? bodies.find((b) => b.id === overlay.id) : undefined;

  const fallback: ArchiveImpactDTO = {
    questionCount: 0,
    descendantCount: 0,
    sourceCount: archiving?.sourceCount ?? 0,
  };
  const impact = useImpact(
    archiving !== undefined,
    archiving && actions?.loadImpact ? () => actions.loadImpact!(archiving.id) : undefined,
    fallback,
    preview?.impact,
  );

  async function setStatus(b: ExamBodyDTO, next: ExamBodyDTO['status']) {
    setBodies((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: next } : x)));
    const r = await safe(actions?.setStatus?.(b.id, next));
    if (r && !r.ok)
      setBodies((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: b.status } : x)));
    else setToast(next === 'ARCHIVED' ? t.academic.archivedDone : t.academic.saved);
  }

  const name = (b: ExamBodyDTO) => (lang === 'bn' ? b.nameBn : b.nameEn);

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/exam-bodies"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[960px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{t.examBodies.title}</h1>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {toast && <Banner tone="success">{toast}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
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

        {(status === 'success' || status === 'offline') && (
          <>
            <div>
              <Button
                disabled={offline}
                onClick={() => setOverlay({ type: 'form', mode: 'create' })}
              >
                <span className="inline-flex items-center gap-2">
                  <PlusIcon size={18} />
                  {t.examBodies.add}
                </span>
              </Button>
            </div>

            {bodies.length === 0 ? (
              <EmptyState message={t.academic.emptyTitle} />
            ) : (
              <>
                {/* Phone: two-line list items */}
                <ul className="flex flex-col gap-2 tablet:hidden">
                  {bodies.map((b) => (
                    <li
                      key={b.id}
                      className="flex flex-col gap-2 rounded-control border border-hairline bg-surface p-3"
                    >
                      <div>
                        <p lang="bn" className="text-ui text-ink">
                          {b.nameBn}
                        </p>
                        <p lang="en" className="text-caption text-ink-muted">
                          {b.nameEn}
                        </p>
                      </div>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted">
                        <span className="num">{b.code}</span>
                        <span>{t.examBodies.types[b.type]}</span>
                        <StatusBadge t={t} status={b.status} />
                        {b.sourceCount > 0 && (
                          <span>
                            {fmt(t.examBodies.papers, { n: formatCount(b.sourceCount, lang) })}
                          </span>
                        )}
                      </p>
                      <RowActions
                        t={t}
                        b={b}
                        label={name(b)}
                        offline={offline}
                        setOverlay={setOverlay}
                        onRestore={() => void setStatus(b, 'ACTIVE')}
                      />
                    </li>
                  ))}
                </ul>

                {/* Tablet and up: table */}
                <div className="hidden overflow-x-auto tablet:block">
                  <table className="w-full border-collapse text-start text-ui">
                    <thead>
                      <tr className="border-b border-hairline text-caption text-ink-muted">
                        <th scope="col" className="px-3 py-2 text-start font-normal">
                          {t.examBodies.columns.name}
                        </th>
                        <th scope="col" className="px-3 py-2 text-start font-normal">
                          {t.examBodies.columns.code}
                        </th>
                        <th scope="col" className="px-3 py-2 text-start font-normal">
                          {t.examBodies.columns.type}
                        </th>
                        <th scope="col" className="px-3 py-2 text-start font-normal">
                          {t.examBodies.columns.status}
                        </th>
                        <th scope="col" className="px-3 py-2 text-start font-normal">
                          {t.examBodies.columns.actions}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {bodies.map((b) => (
                        <tr key={b.id} className="border-b border-hairline align-top">
                          <th scope="row" className="px-3 py-2 text-start font-normal">
                            <span lang="bn" className="block text-ink">
                              {b.nameBn}
                            </span>
                            <span lang="en" className="block text-caption text-ink-muted">
                              {b.nameEn}
                            </span>
                          </th>
                          <td className="num px-3 py-2 text-ink">{b.code}</td>
                          <td className="px-3 py-2 text-ink">{t.examBodies.types[b.type]}</td>
                          <td className="px-3 py-2">
                            <StatusBadge t={t} status={b.status} />
                          </td>
                          <td className="px-3 py-2">
                            <RowActions
                              t={t}
                              b={b}
                              label={name(b)}
                              offline={offline}
                              setOverlay={setOverlay}
                              onRestore={() => void setStatus(b, 'ACTIVE')}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {overlay?.type === 'form' && (overlay.mode === 'create' || editing) && (
        <ExamBodyDrawer
          key={overlay.mode === 'edit' ? overlay.id : 'new'}
          t={t}
          mode={overlay.mode}
          initial={editing ? toForm(editing) : EMPTY_BODY_FORM}
          archiveBlocked={editing?.archiveBlocked}
          offline={offline}
          forcedSaving={preview?.drawerSaving}
          initialErrors={preview?.drawerErrors}
          initialFormError={preview?.drawerFormError}
          onClose={() => setOverlay(null)}
          onSave={async (v) => {
            if (editing) {
              const r = (await safe(actions?.update?.(editing.id, v))) ?? { ok: true as const };
              if (r.ok) {
                setBodies((prev) =>
                  prev.map((x) =>
                    x.id === editing.id
                      ? { ...x, nameBn: v.nameBn, nameEn: v.nameEn, status: v.status }
                      : x,
                  ),
                );
                setToast(t.academic.saved);
                setOverlay(null);
              }
              return r;
            }
            const r = (await safe(actions?.create?.(v))) ?? { ok: true as const };
            if (r.ok) {
              if (!actions?.create)
                setBodies((prev) => [
                  ...prev,
                  {
                    id: `new-${Date.now()}`,
                    ...v,
                    sortOrder: prev.length + 1,
                    sourceCount: 0,
                    archiveBlocked: false,
                  },
                ]);
              setToast(t.academic.saved);
              setOverlay(null);
            }
            return r;
          }}
        />
      )}

      {archiving && (
        <ArchiveImpactDialog
          t={t}
          lang={lang}
          open
          name={name(archiving)}
          impact={impact.state}
          offline={offline}
          busy={busy}
          onRetry={impact.retry}
          onClose={() => setOverlay(null)}
          onConfirm={async () => {
            setBusy(true);
            await setStatus(archiving, 'ARCHIVED');
            setBusy(false);
            setOverlay(null);
          }}
        />
      )}
    </AdminShell>
  );
}

function RowActions({
  t,
  b,
  label,
  offline,
  setOverlay,
  onRestore,
}: {
  t: Dict;
  b: ExamBodyDTO;
  label: string;
  offline: boolean;
  setOverlay: (o: Overlay) => void;
  onRestore: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <Button
        variant="ghost"
        disabled={offline}
        aria-label={`${t.academic.edit}: ${label}`}
        onClick={() => setOverlay({ type: 'form', mode: 'edit', id: b.id })}
      >
        {t.academic.edit}
      </Button>
      {b.status === 'ARCHIVED' ? (
        <Button
          variant="ghost"
          disabled={offline}
          aria-label={`${t.examBodies.restore}: ${label}`}
          onClick={onRestore}
        >
          {t.examBodies.restore}
        </Button>
      ) : (
        <Button
          variant="ghost"
          disabled={offline || b.archiveBlocked}
          aria-label={`${t.examBodies.archive}: ${label}`}
          onClick={() => setOverlay({ type: 'archive', id: b.id })}
        >
          {t.examBodies.archive}
        </Button>
      )}
      {b.archiveBlocked && (
        <p className="w-full text-caption text-ink-muted">{t.examBodies.archiveBlocked}</p>
      )}
    </div>
  );
}
