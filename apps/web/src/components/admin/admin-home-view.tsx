import Link from 'next/link';
import type { Dict } from '@/i18n';
import { highestRole } from '@hsc/db';
import type { NavItem } from '@/lib/admin-nav';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { ContentDashboard } from '@/components/admin/content-dashboard';
import type { DashboardDTO } from '@/dto/admin/dashboard';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { ChevronRightIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';

export type AdminHomeStatus = 'success' | 'loading' | 'error' | 'offline';

/** ADM-01 (P1-S2): a landing page that only links to screens the user may open. */
export function AdminHomeView({
  t,
  user,
  nav,
  status,
  showImport,
  referenceId,
  dashboard,
  signOutAction,
  onRetry,
}: {
  t: Dict;
  user: ShellUser;
  /** Already filtered through `authorize`; the page never decides who sees what. */
  nav: NavItem[];
  status: AdminHomeStatus;
  showImport: boolean;
  referenceId?: string;
  /** Content progress (P2-S9a). Absent for roles without content access and while it loads. */
  dashboard?: DashboardDTO | null;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
}) {
  const links = nav.filter((i) => i.key !== 'home');
  const top = highestRole(user.roles);
  return (
    <AdminShell t={t} user={user} nav={nav} currentPath="/admin" signOutAction={signOutAction}>
      <div className="flex max-w-[1040px] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-title text-ink desktop:text-display">
            {t.admin.welcome}, {user.displayName}
          </h1>
          {top && (
            <p className="text-ui text-ink-muted">
              {t.admin.yourRole}:{' '}
              <span className="rounded-pill bg-tint px-2 py-0.5 text-caption text-ink">
                {t.admin.roles[top]}
              </span>
            </p>
          )}
        </div>

        {status === 'offline' && <Banner tone="offline">{t.common.offlineBanner}</Banner>}

        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12" />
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

        {(status === 'success' || status === 'offline') &&
          (links.length === 0 ? (
            <EmptyState message={t.admin.noScreens} />
          ) : (
            <section aria-labelledby="links-h" className="flex flex-col gap-2">
              <h2 id="links-h" className="text-section text-ink">
                {t.admin.linksTitle}
              </h2>
              <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
                {links.map((i) => (
                  <li key={i.key}>
                    <Link
                      href={i.href}
                      className="flex min-h-12 items-center justify-between gap-3 py-2 text-ui text-ink hover:bg-tint"
                    >
                      {t.admin.nav[i.key]}
                      <ChevronRightIcon size={20} className="text-ink-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

        {dashboard && (status === 'success' || status === 'offline') && (
          <ContentDashboard t={t} data={dashboard} nav={nav} />
        )}

        {showImport && status !== 'loading' && status !== 'error' && (
          <LinkButton href="/admin/imports/new">{t.admin.newImport}</LinkButton>
        )}
      </div>
    </AdminShell>
  );
}
