'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { whenText } from '@/components/exam/format';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { AuditActorOption, AuditListDTO } from '@/dto/admin/audit';
import type { Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { Chip, LIST_CLASS } from './shared';

// ADM-26 Audit log (PRD J.14, L.9). Filters (actor, entity / question code, action, date range) are a plain GET form with
// cursor pagination. Each row expands to its before / after JSON. A Content Admin sees only their own actions; only a Super
// Admin gets the CSV export. The IP hash is never shown.

export type AuditStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

export interface AuditFilters {
  actor?: string | undefined;
  entity?: string | undefined;
  action?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

function Json({ value, label, empty }: { value: unknown; label: string; empty: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-caption text-ink-muted">{label}</p>
      {value === null || value === undefined ? (
        <p className="text-caption text-ink-subtle">{empty}</p>
      ) : (
        <pre
          tabIndex={0}
          dir="ltr"
          className="num max-h-64 overflow-auto rounded-control bg-tint p-3 text-caption text-ink"
        >
          {JSON.stringify(value, null, 2)}
        </pre>
      )}
    </div>
  );
}

export function AuditView({
  t,
  user,
  nav,
  status,
  data,
  actors,
  filters,
  moreHref,
  exportHref,
  signOutAction,
  referenceId,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: AuditStatus;
  data: AuditListDTO;
  /** Staff the actor filter offers; empty for a Content Admin (own actions only). */
  actors: readonly AuditActorOption[];
  filters: AuditFilters;
  moreHref: string | null;
  /** Super Admin only (`audit.export`); null hides the button. */
  exportHref: string | null;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
}) {
  const l = t.adminPlatform.audit;
  const c = t.adminPlatform.common;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const own = data.scope === 'own';
  const filtered = Boolean(
    filters.actor || filters.entity || filters.action || filters.from || filters.to,
  );
  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/audit"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[980px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{l.title}</h1>
        <p className="text-ui text-ink-muted">{own ? l.descriptionOwn : l.descriptionAll}</p>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        <form
          method="get"
          className="flex flex-col gap-3 rounded-card border border-hairline p-3 tablet:grid tablet:grid-cols-2 desktop:grid-cols-3"
        >
          {!own && (
            <SelectField
              label={l.actorLabel}
              name="actor"
              defaultValue={filters.actor ?? ''}
              options={[
                { value: '', label: l.allActors },
                ...actors.map((a) => ({
                  value: a.id,
                  label: `${a.displayName} · ${t.admin.roles[a.role as keyof typeof t.admin.roles] ?? a.role}`,
                })),
              ]}
            />
          )}
          <TextField
            label={l.entityLabel}
            name="entity"
            defaultValue={filters.entity ?? ''}
            helper={l.entityHelp}
            maxLength={60}
            autoComplete="off"
          />
          <TextField
            label={l.actionLabel}
            name="action"
            defaultValue={filters.action ?? ''}
            helper={l.actionHelp}
            maxLength={60}
            autoComplete="off"
          />
          <TextField label={l.from} name="from" type="date" defaultValue={filters.from ?? ''} />
          <TextField label={l.to} name="to" type="date" defaultValue={filters.to ?? ''} />
          <div className="flex flex-col gap-3 tablet:flex-row tablet:items-end">
            <Button type="submit" variant="secondary">
              {l.apply}
            </Button>
            {exportHref && (
              <a href={exportHref} className={buttonClass('ghost')} download>
                {l.export}
              </a>
            )}
          </div>
        </form>
        {exportHref && <p className="text-caption text-ink-muted">{l.exportNote}</p>}

        {status === 'loading' && (
          <DelayedSkeleton label={l.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16" />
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
        {status === 'empty' && <EmptyState message={filtered ? l.emptyFiltered : l.empty} />}

        {(status === 'success' || status === 'offline') && (
          <ul className={LIST_CLASS} data-testid="audit-rows">
            {data.items.map((r) => (
              <li key={r.id} data-testid="audit-row" className="py-2">
                <details className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none flex-col justify-center gap-1 hover:bg-tint [&::-webkit-details-marker]:hidden">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="num text-ui text-ink" dir="ltr">
                        {r.action}
                      </span>
                      {r.actorRole && (
                        <Chip>
                          {t.admin.roles[r.actorRole as keyof typeof t.admin.roles] ?? r.actorRole}
                        </Chip>
                      )}
                    </span>
                    <span className="text-caption text-ink-muted">
                      {r.actorName ?? l.system} · {whenText(r.createdAt, 'bn')}
                    </span>
                    <span className="num text-caption text-ink-muted" dir="ltr">
                      {r.entityType} · {r.entityCode ?? r.entityId}
                    </span>
                  </summary>
                  <div className="mt-2 flex flex-col gap-3">
                    <p className="text-caption text-ink-muted">{l.details}</p>
                    <div className="grid gap-3 desktop:grid-cols-2">
                      <Json value={r.before} label={l.before} empty={l.nothing} />
                      <Json value={r.after} label={l.after} empty={l.nothing} />
                    </div>
                    {r.entityHref && (
                      <div>
                        <Link href={r.entityHref} className={buttonClass('ghost')}>
                          {l.open}
                        </Link>
                      </div>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        {moreHref && (status === 'success' || status === 'offline') && (
          <div>
            <Link href={moreHref} className={buttonClass('secondary')}>
              {c.more}
            </Link>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
