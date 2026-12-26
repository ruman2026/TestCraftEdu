'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { PlanListDTO, PlanRowDTO } from '@/dto/admin/payments';
import { fmt, formatCount, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { taka } from './shared';

// ADM-17 Plans list (PRD I.1). Rows: code, audience, price, term, status, rank. "নতুন প্ল্যান" opens the editor in create
// mode (`/admin/plans/new`).

export type PlansListStatus = 'success' | 'loading' | 'error' | 'offline';

export function termText(
  t: Dict,
  p: Pick<PlanRowDTO, 'isFree' | 'durationDays' | 'fixedEndAt'>,
): string {
  const l = t.adminPlans.list;
  if (p.isFree) return l.free;
  if (p.fixedEndAt)
    return fmt(l.until, {
      date: new Intl.DateTimeFormat('bn-BD', {
        timeZone: 'Asia/Dhaka',
        dateStyle: 'medium',
      }).format(new Date(p.fixedEndAt)),
    });
  return p.durationDays ? fmt(l.days, { n: formatCount(p.durationDays, 'bn') }) : '—';
}

export function PlanStatusChip({ t, status }: { t: Dict; status: PlanRowDTO['status'] }) {
  return (
    <span
      className={cn(
        'rounded-pill px-2 py-0.5 text-caption',
        status === 'ACTIVE' ? 'bg-success-tint text-success-text' : 'bg-tint text-ink-muted',
      )}
    >
      {t.adminPlans.list.status[status]}
    </span>
  );
}

export function PlansListView({
  t,
  user,
  nav,
  status,
  data,
  signOutAction,
  referenceId,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: PlansListStatus;
  data: PlanListDTO;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
}) {
  const l = t.adminPlans.list;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/plans"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title text-ink desktop:text-display">{l.title}</h1>
          <Link href="/admin/plans/new" className={buttonClass('primary')}>
            {l.newButton}
          </Link>
        </div>
        <p className="text-ui text-ink-muted">{l.description}</p>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {status === 'loading' && (
          <DelayedSkeleton label={l.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-20" />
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
        {(status === 'success' || status === 'offline') && (
          <ul
            className="flex flex-col divide-y divide-hairline border-y border-hairline"
            data-testid="plan-rows"
          >
            {data.items.map((p) => (
              <li key={p.id} data-testid="plan-row">
                <Link
                  href={`/admin/plans/${p.id}`}
                  className="flex min-h-16 flex-col gap-1 py-3 hover:bg-tint"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-ui text-ink">{p.nameBn}</span>
                    <PlanStatusChip t={t} status={p.status} />
                    <span className="rounded-pill bg-brand-tint px-2 py-0.5 text-caption text-brand">
                      {l.audience[p.audience]}
                    </span>
                  </span>
                  <span className="num text-caption text-ink-muted">
                    {p.code} · {p.isFree ? l.free : taka(t, p.priceBdt)} · {termText(t, p)} ·{' '}
                    {fmt(l.rank, { n: formatCount(p.rank, 'bn') })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminShell>
  );
}
