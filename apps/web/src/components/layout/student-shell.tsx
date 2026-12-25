'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Lang } from '@/i18n';
import { activeTab, STUDENT_TABS, type StudentTab } from '@/lib/student-nav';
import { setUiLang } from '@/lib/use-ui-lang';
import { cn } from '@/components/ui/cn';
import {
  BookOpenIcon,
  ChevronLeftIcon,
  FileTextIcon,
  HomeIcon,
  TimerIcon,
  UserIcon,
} from '@/components/ui/icons';
import type { ByLang, StudentCopy } from '@/components/student/copy';
import { SearchLauncher, type SearchBoxPreview } from '@/components/student/search-box';
import { StudentCopyProvider, useStudent } from '@/components/student/student-context';

const ICON: Record<StudentTab, (p: { size?: number }) => ReactNode> = {
  home: HomeIcon,
  board: FileTextIcon,
  practice: BookOpenIcon,
  exams: TimerIcon,
  me: UserIcon,
};

function BackButton({ label }: { label: string }) {
  return (
    <Link
      href="/"
      aria-label={label}
      // Back to where the student came from when that is this site; a shared link opened cold goes Home.
      onClick={(e) => {
        if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) {
          e.preventDefault();
          window.history.back();
        }
      }}
      className="tap flex size-12 shrink-0 items-center justify-center rounded-control text-ink hover:bg-tint"
    >
      <ChevronLeftIcon size={24} />
    </Link>
  );
}

function Brand({ name }: { name: string }) {
  return (
    <Link
      href="/"
      className="tap flex min-h-12 shrink-0 items-center gap-2 rounded-control px-2 text-ui text-ink hover:bg-tint"
    >
      {/* decorative mint dot is the only allowed use of the mint token (§2.1) */}
      <span aria-hidden="true" className="size-2.5 rounded-pill bg-mint-deco" />
      {name}
    </Link>
  );
}

function LangToggle({ lang, c }: { lang: Lang; c: StudentCopy }) {
  const tb = c.student.topBar;
  return (
    <button
      type="button"
      onClick={() => setUiLang(lang === 'bn' ? 'en' : 'bn')}
      className="tap flex min-h-12 shrink-0 items-center gap-1 rounded-pill px-3 text-caption hover:bg-tint"
    >
      <span className="sr-only">{tb.switchLang}: </span>
      <span className={lang === 'bn' ? 'text-ink' : 'text-ink-subtle'}>{tb.langBn}</span>
      <span aria-hidden="true" className="text-ink-subtle">
        /
      </span>
      <span lang="en" className={cn('num', lang === 'en' ? 'text-ink' : 'text-ink-subtle')}>
        {tb.langEn}
      </span>
    </button>
  );
}

function Rail({ c, active }: { c: StudentCopy; active: StudentTab | null }) {
  return (
    <ul className="flex flex-col">
      {STUDENT_TABS.map(({ key, href }) => {
        const Icon = ICON[key];
        const on = key === active;
        return (
          <li key={key}>
            <Link
              href={href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'flex min-h-12 items-center gap-3 border-s-[3px] px-4 text-ui hover:bg-tint',
                on ? 'border-brand text-brand' : 'border-transparent text-ink',
              )}
            >
              <Icon size={22} />
              {c.student.nav[key]}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function BottomNav({ c, active }: { c: StudentCopy; active: StudentTab | null }) {
  return (
    <ul className="flex">
      {STUDENT_TABS.map(({ key, href }) => {
        const Icon = ICON[key];
        const on = key === active;
        return (
          <li key={key} className="min-w-0 flex-1">
            <Link
              href={href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'tap relative flex h-16 flex-col items-center justify-center gap-1 text-caption',
                on ? 'text-brand' : 'text-ink-muted',
              )}
            >
              {/* §3.2: active = brand icon and label + 3 px top bar, so it is not colour alone */}
              {on && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 top-0 h-[3px] rounded-b-pill bg-brand"
                />
              )}
              <Icon size={24} />
              <span className="max-w-full truncate px-1">{c.student.nav[key]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

interface ShellProps {
  /** Top-bar title in both languages; absent = the brand (Home). */
  title?: ByLang<string>;
  /** A back button instead of the brand. */
  showBack?: boolean;
  /** Desktop right column (280 px); below the content on mobile (§3.5). */
  aside?: ReactNode;
  /** Path override for the preview gallery and tests; the live app reads the router. */
  pathname?: string;
  /** No right column and no 68ch cap: the page lays out its own columns (PUB-13 filters + results). */
  wide?: boolean;
  /** Fixed OV-07 state for the preview gallery and tests. */
  searchPreview?: SearchBoxPreview;
  children: ReactNode;
}

function Chrome({ title, showBack, aside, pathname, wide, searchPreview, children }: ShellProps) {
  const { lang, c } = useStudent();
  const routerPath = usePathname();
  const path = pathname ?? routerPath;
  const active = activeTab(path);
  const tb = c.student.topBar;
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:m-2 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2"
      >
        {c.common.skipToContent}
      </a>
      {/* §3.2: 56 px sticky top bar — back or brand, one-line title, search, বাংলা / EN */}
      <header className="sticky top-0 z-20 bg-surface shadow-sticky">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-1 px-2 tablet:px-4">
          {showBack ? <BackButton label={tb.back} /> : <Brand name={c.appName} />}
          <p className="min-w-0 flex-1 truncate px-1 text-ui text-ink">{title?.[lang]}</p>
          <SearchLauncher pathname={path} preview={searchPreview} />
          <LangToggle lang={lang} c={c} />
        </div>
      </header>

      <div
        className={cn(
          'mx-auto max-w-[1280px] desktop:grid desktop:gap-x-8 desktop:pe-8',
          wide
            ? 'desktop:grid-cols-[240px_minmax(0,1fr)]'
            : 'desktop:grid-cols-[240px_minmax(0,1fr)_280px]',
        )}
      >
        {/* §3.5: 240 px left rail with the same five destinations */}
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] border-e border-hairline py-4 desktop:block">
          <nav aria-label={c.student.nav.label}>
            <Rail c={c} active={active} />
          </nav>
        </aside>
        <main
          id="main"
          className={cn(
            'min-w-0 px-4 pt-4 pb-6 tablet:px-6 desktop:px-0 desktop:pt-6',
            !wide && 'desktop:max-w-[68ch]',
          )}
        >
          {children}
        </main>
        {aside && !wide && (
          <div className="min-w-0 px-4 pb-6 tablet:px-6 desktop:px-0 desktop:pt-6">{aside}</div>
        )}
      </div>
      {/* room for the fixed bottom nav on mobile */}
      <div aria-hidden="true" className="h-20 desktop:hidden" />

      {/* §3.2: 64 px bottom navigation + safe area, mobile and tablet only */}
      <nav
        aria-label={c.student.nav.label}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-hairline bg-surface pb-[env(safe-area-inset-bottom)] desktop:hidden"
      >
        <BottomNav c={c} active={active} />
      </nav>
    </div>
  );
}

/** Student app shell (DESIGN_SYSTEM §3.2 mobile, §3.5 desktop). Provides the copy to every student island. */
export function StudentShell({
  copy,
  lang,
  ...rest
}: ShellProps & { copy: ByLang<StudentCopy>; lang?: Lang }) {
  return (
    <StudentCopyProvider copy={copy} lang={lang}>
      <Chrome {...rest} />
    </StudentCopyProvider>
  );
}
