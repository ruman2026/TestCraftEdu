'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { UserListDTO } from '@/dto/admin/users';
import { fmt, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { Chip, dateText, LIST_CLASS } from './shared';

// ADM-20 Users (PRD C.1, L.9). The email is masked here (`ra•••@gmail.com`); the full address is only on ADM-21. Filters
// are a plain GET form, so the page is linkable and works without JavaScript. Cursor pagination ("more" is a link).

export type UsersListStatus = 'success' | 'loading' | 'empty' | 'error' | 'offline';

export interface UserFilters {
  q?: string | undefined;
  role?: string | undefined;
  status?: string | undefined;
}

const ROLES = [
  'STUDENT',
  'TEACHER',
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
] as const;
const STATUSES = ['ACTIVE', 'SUSPENDED', 'DELETED'] as const;

export function UsersListView({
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
  status: UsersListStatus;
  data: UserListDTO;
  filters: UserFilters;
  moreHref: string | null;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
}) {
  const l = t.adminPlatform.users;
  const c = t.adminPlatform.common;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const filtered = Boolean(filters.q || filters.role || filters.status);
  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/users"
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
            label={l.roleLabel}
            name="role"
            defaultValue={filters.role ?? ''}
            options={[
              { value: '', label: c.all },
              ...ROLES.map((r) => ({ value: r, label: t.admin.roles[r] })),
            ]}
          />
          <SelectField
            label={l.statusLabel}
            name="status"
            defaultValue={filters.status ?? ''}
            options={[
              { value: '', label: c.all },
              ...STATUSES.map((s) => ({ value: s, label: l.status[s] })),
            ]}
          />
          <Button type="submit" variant="secondary">
            {c.apply}
          </Button>
        </form>

        {status === 'loading' && (
          <DelayedSkeleton label={l.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20" />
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
          <ul className={LIST_CLASS} data-testid="user-rows">
            {data.items.map((u) => (
              <li key={u.id} data-testid="user-row">
                <Link
                  href={`/admin/users/${u.id}`}
                  className="flex min-h-20 flex-col gap-1 py-3 hover:bg-tint"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-ui text-ink">{u.displayName}</span>
                    {u.status !== 'ACTIVE' && (
                      <Chip tone={u.status === 'SUSPENDED' ? 'danger' : 'warning'}>
                        {l.status[u.status]}
                      </Chip>
                    )}
                    {u.roles
                      .filter((r) => r !== 'STUDENT')
                      .map((r) => (
                        <Chip key={r} tone="brand">
                          {t.admin.roles[r]}
                        </Chip>
                      ))}
                  </span>
                  <span className="num text-caption text-ink-muted" dir="ltr">
                    {u.emailMasked} · {u.referenceCode}
                  </span>
                  <span className="text-caption text-ink-muted">
                    {l.plan}: {u.planNameBn ?? l.freePlan} ·{' '}
                    {fmt(l.joined, { date: dateText(u.createdAt) })}
                  </span>
                </Link>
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
