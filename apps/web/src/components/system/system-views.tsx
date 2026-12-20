'use client';

import type { Dict } from '@/i18n';
import { LinkButton, Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/messages';

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center gap-6 px-4 py-10"
    >
      {children}
    </main>
  );
}

/** SYS-01. The search field from the inventory arrives with search in P2-S3; until then: one line + home. */
export function NotFoundView({ t, staff }: { t: Dict; staff?: boolean }) {
  return (
    <Centered>
      <h1 className="text-title text-ink">{t.system.notFound.title}</h1>
      <LinkButton href={staff ? '/admin' : '/'}>
        {staff ? t.common.adminHome : t.common.home}
      </LinkButton>
    </Centered>
  );
}

export type NeededRole = 'CONTENT_ADMIN' | 'ADMIN' | 'SUPER_ADMIN' | 'STAFF';

/** SYS-03. Staff are told which role the page needs; students just get the plain message. */
export function ForbiddenView({ t, neededRole }: { t: Dict; neededRole?: NeededRole }) {
  const need = neededRole
    ? {
        CONTENT_ADMIN: t.system.forbidden.needsContentAdmin,
        ADMIN: t.system.forbidden.needsAdmin,
        SUPER_ADMIN: t.system.forbidden.needsSuperAdmin,
        STAFF: t.system.forbidden.needsStaff,
      }[neededRole]
    : undefined;
  return (
    <Centered>
      <h1 className="text-title text-ink">{t.system.forbidden.title}</h1>
      {need && <p className="text-ui text-ink-muted">{need}</p>}
      <LinkButton href="/">{t.common.home}</LinkButton>
    </Centered>
  );
}

/** SYS-02. A reference id lets support find the server log line; no codes, no stack traces. */
export function ErrorView({
  t,
  referenceId,
  onRetry,
}: {
  t: Dict;
  referenceId?: string;
  onRetry?: () => void;
}) {
  return (
    <Centered>
      <ErrorState
        message={t.system.error.title}
        referenceLabel={t.common.reference}
        referenceId={referenceId}
        action={
          <div className="flex flex-wrap gap-3">
            <Button onClick={onRetry}>{t.common.retry}</Button>
            <LinkButton href="/" variant="secondary">
              {t.common.home}
            </LinkButton>
          </div>
        }
      />
    </Centered>
  );
}
