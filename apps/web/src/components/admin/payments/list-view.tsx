'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { whenText } from '@/components/exam/format';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { AlertTriangleIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { PaymentListDTO } from '@/dto/admin/payments';
import type { Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { taka } from './shared';

// ADM-15 Payments queue (PRD I.4, J.9). Oldest first for PENDING. The sender number is masked here (PRD I.10); the full
// number is only on ADM-16. Filters are a plain GET form, so the page works (and is linkable) without JavaScript.

export type PaymentsListStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

export interface PaymentFilters {
  status?: string | undefined;
  q?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'REVERSED'] as const;

export function StatusChip({ t, status }: { t: Dict; status: (typeof STATUSES)[number] }) {
  const tone =
    status === 'APPROVED'
      ? 'bg-success-tint text-success-text'
      : status === 'PENDING'
        ? 'bg-warning-tint text-warning-text'
        : 'bg-danger-tint text-danger-text';
  return (
    <span className={cn('rounded-pill px-2 py-0.5 text-caption', tone)}>
      {t.adminPayments.status[status]}
    </span>
  );
}

export function PaymentsListView({
  t,
  user,
  nav,
  status,
  data,
  filters,
  moreHref,
  signOutAction,
  referenceId,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: PaymentsListStatus;
  data: PaymentListDTO;
  filters: PaymentFilters;
  moreHref: string | null;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
}) {
  const l = t.adminPayments.list;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const filtered = Boolean(
    filters.q || filters.from || filters.to || (filters.status && filters.status !== 'PENDING'),
  );
  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/payments"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[980px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{l.title}</h1>
        <p className="text-ui text-ink-muted">{l.description}</p>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        <form
          method="get"
          className="flex flex-col gap-3 rounded-card border border-hairline p-3 desktop:flex-row desktop:items-end"
        >
          <div className="desktop:flex-1">
            <TextField
              label={l.searchLabel}
              name="q"
              defaultValue={filters.q ?? ''}
              helper={l.searchHelp}
              maxLength={80}
              autoComplete="off"
            />
          </div>
          <SelectField
            label={l.statusLabel}
            name="status"
            defaultValue={filters.status ?? 'PENDING'}
            options={[
              ...STATUSES.map((s) => ({ value: s, label: t.adminPayments.status[s] })),
              { value: '', label: l.all },
            ]}
          />
          <TextField label={l.from} name="from" type="date" defaultValue={filters.from ?? ''} />
          <TextField label={l.to} name="to" type="date" defaultValue={filters.to ?? ''} />
          <Button type="submit" variant="secondary">
            {l.apply}
          </Button>
        </form>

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
            referenceLabel={l.reference}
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
          <ul
            className="flex flex-col divide-y divide-hairline border-y border-hairline"
            data-testid="payment-rows"
          >
            {data.items.map((p) => {
              const short = p.differenceBdt < 0;
              const over = p.differenceBdt > 0;
              return (
                <li key={p.id} data-testid="payment-row">
                  <Link
                    href={`/admin/payments/${p.id}`}
                    className="flex min-h-20 flex-col gap-1 py-3 hover:bg-tint"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-ui text-ink">{p.planNameBn}</span>
                      <StatusChip t={t} status={p.status} />
                      {p.previouslyRejected && (
                        <span className="rounded-pill bg-danger-tint px-2 py-0.5 text-caption text-danger-text">
                          {l.previouslyRejected}
                        </span>
                      )}
                    </span>
                    <span className="num flex flex-wrap items-center gap-x-3 text-ui text-ink">
                      <span>
                        {l.expected} {taka(t, p.expectedBdt)}
                      </span>
                      <span>
                        {l.claimed} {taka(t, p.claimedBdt)}
                      </span>
                      {(short || over) && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 text-caption',
                            short ? 'text-danger-text' : 'text-warning-text',
                          )}
                        >
                          <AlertTriangleIcon size={16} aria-hidden="true" />
                          {taka(t, Math.abs(p.differenceBdt))} {short ? l.shortBy : l.moreBy}
                        </span>
                      )}
                    </span>
                    <span className="num text-caption text-ink-muted">
                      {p.senderMasked} · {p.trxId} · {p.referenceCode} ·{' '}
                      {whenText(p.submittedAt, 'bn')}
                    </span>
                    <span className="text-caption text-ink-muted">{p.userEmail}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {moreHref && (status === 'success' || status === 'offline') && (
          <div>
            <Link href={moreHref} className={buttonClass('secondary')}>
              {l.more}
            </Link>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
