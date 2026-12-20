import type { ReactNode } from 'react';
import type { Dict } from '@/i18n';

/** Centred 400 px column for AUTH-01/03/04/05 (UI_PAGE_INVENTORY). Mobile and desktop share it. */
export function AuthShell({ t, children }: { t: Dict; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-10 tablet:py-16">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:mb-4 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2"
      >
        {t.common.skipToContent}
      </a>
      <div className="w-full max-w-[400px]">
        <p className="mb-8 flex items-center gap-2 text-section text-ink">
          {/* decorative mint dot is the only allowed use of the mint token (§2.1) */}
          <span aria-hidden="true" className="size-2.5 rounded-pill bg-mint-deco" />
          {t.app.name}
        </p>
        <main id="main" className="flex flex-col gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-title text-ink desktop:text-display">{children}</h1>;
}
