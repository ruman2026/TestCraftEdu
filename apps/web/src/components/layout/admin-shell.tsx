import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Role } from '@hsc/db';
import type { Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { cn } from '@/components/ui/cn';
import { ChevronRightIcon, LogOutIcon, MenuIcon, UserIcon } from '@/components/ui/icons';
import { ShortcutsHelp } from './shortcuts-help';

export interface ShellUser {
  displayName: string;
  roles: readonly Role[];
}

function NavList({ t, nav, currentPath }: { t: Dict; nav: NavItem[]; currentPath: string }) {
  return (
    <ul className="flex flex-col">
      {nav.map((i) => {
        const active = i.href === currentPath;
        return (
          <li key={i.key}>
            <Link
              href={i.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-12 items-center border-s-[3px] px-4 text-ui hover:bg-tint',
                active ? 'border-brand text-brand' : 'border-transparent text-ink',
              )}
            >
              {t.admin.nav[i.key]}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Staff shell (DESIGN_SYSTEM §3.5): 56 px sticky top bar everywhere, a 240 px left rail from 1280 px,
 * and the same links in a menu below that. Usable at 360 px (PRD J). `<details>` keeps it JS-free.
 */
export function AdminShell({
  t,
  user,
  nav,
  currentPath,
  signOutAction,
  shortcutsOpen,
  children,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  currentPath: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  /** Preview gallery only (OV-44): open the shortcuts dialog from the start. */
  shortcutsOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:m-2 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2"
      >
        {t.common.skipToContent}
      </a>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-surface px-4 shadow-sticky tablet:px-6">
        <details className="relative desktop:hidden">
          <summary
            aria-label={t.common.menu}
            className="tap flex size-12 cursor-pointer list-none items-center justify-center rounded-control text-ink hover:bg-tint [&::-webkit-details-marker]:hidden"
          >
            <MenuIcon size={24} />
          </summary>
          <nav
            aria-label={t.admin.title}
            className="absolute start-0 top-full mt-1 w-64 rounded-control bg-surface py-2 shadow-sheet"
          >
            <NavList t={t} nav={nav} currentPath={currentPath} />
          </nav>
        </details>

        <p className="flex min-w-0 flex-1 items-center gap-2 text-ui text-ink">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-pill bg-mint-deco" />
          <span className="truncate">{t.app.name}</span>
          <span className="text-ink-subtle">·</span>
          <span className="text-ink-muted">{t.admin.title}</span>
        </p>

        <ShortcutsHelp t={t} initialOpen={shortcutsOpen ?? false} />

        <details className="relative">
          <summary
            aria-label={`${t.admin.account}: ${user.displayName}`}
            className="tap flex size-12 cursor-pointer list-none items-center justify-center rounded-pill text-ink hover:bg-tint [&::-webkit-details-marker]:hidden"
          >
            <UserIcon size={24} />
          </summary>
          <div className="absolute end-0 top-full mt-1 w-64 rounded-control bg-surface py-2 shadow-sheet">
            <p className="truncate px-4 py-2 text-caption text-ink-muted">{user.displayName}</p>
            <Link
              href="/me/devices"
              className="flex min-h-12 items-center gap-3 px-4 text-ui text-ink hover:bg-tint"
            >
              <ChevronRightIcon size={16} className="text-ink-subtle" />
              {t.admin.nav.devices}
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex min-h-12 w-full items-center gap-3 px-4 text-start text-ui text-ink hover:bg-tint"
              >
                <LogOutIcon size={16} className="text-ink-subtle" />
                {t.common.signOut}
              </button>
            </form>
          </div>
        </details>
      </header>

      <div className="mx-auto flex max-w-[1280px]">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 border-e border-hairline py-4 desktop:block">
          <nav aria-label={t.admin.title}>
            <NavList t={t} nav={nav} currentPath={currentPath} />
          </nav>
        </aside>
        <main id="main" className="min-w-0 flex-1 px-4 py-6 tablet:px-6 desktop:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
