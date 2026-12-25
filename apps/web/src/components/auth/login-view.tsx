import Link from 'next/link';
import type { Dict } from '@/i18n';
import { AuthShell, PageTitle } from '@/components/layout/auth-shell';
import { Banner } from '@/components/ui/banner';
import { buttonClass } from '@/components/ui/button';
import { GoogleIcon } from '@/components/ui/icons';
import { SubmitButton } from '@/components/ui/submit-button';
import { TextField } from '@/components/ui/text-field';

/** Every state AUTH-01 can be in (UI_PAGE_INVENTORY AUTH-01, C.1). */
export type LoginStatus =
  | 'idle'
  | 'loading'
  | 'invalid'
  | 'suspended'
  | 'deleted'
  | 'account-not-linked'
  | 'reset-required'
  | 'rate-limited'
  | 'error';

export interface LoginViewProps {
  t: Dict;
  status: LoginStatus;
  offline?: boolean;
  supportContact: string;
  emailDefault?: string;
  /** Already passed through safeNextPath by the page; carried to the actions as a hidden field. */
  next?: string;
  forgotHref?: string;
  /** Server actions. Absent in the preview gallery. */
  emailAction?: (formData: FormData) => void | Promise<void>;
  googleAction?: (formData: FormData) => void | Promise<void>;
}

export function LoginView({
  t,
  status,
  offline,
  supportContact,
  emailDefault,
  next,
  forgotHref = '/forgot-password',
  emailAction,
  googleAction,
}: LoginViewProps) {
  const L = t.login;
  const off = !!offline;
  return (
    <AuthShell t={t}>
      <div className="flex flex-col gap-2">
        <PageTitle>{L.title}</PageTitle>
        <p className="text-ui text-ink-muted">{L.valueLine}</p>
      </div>

      {off && <Banner tone="offline">{L.offline}</Banner>}
      {status === 'invalid' && <Banner tone="error">{L.invalid}</Banner>}
      {status === 'rate-limited' && <Banner tone="warning">{t.common.rateLimited}</Banner>}
      {status === 'error' && <Banner tone="error">{L.genericError}</Banner>}
      {status === 'account-not-linked' && <Banner tone="info">{L.accountNotLinked}</Banner>}
      {status === 'reset-required' && <Banner tone="info">{L.resetRequired}</Banner>}
      {status === 'deleted' && <Banner tone="info">{L.deleted}</Banner>}
      {status === 'suspended' && (
        <Banner tone="warning">
          {L.suspended} <span className="num break-all">{supportContact}</span>
        </Banner>
      )}

      <form action={googleAction}>
        {next && <input type="hidden" name="next" value={next} />}
        <SubmitButton
          loadingLabel={t.common.working}
          disabled={off}
          forcePending={status === 'loading'}
        >
          <span className="inline-flex items-center gap-3">
            <span className="flex size-6 items-center justify-center rounded-pill bg-surface">
              <GoogleIcon size={16} />
            </span>
            {L.google}
          </span>
        </SubmitButton>
      </form>

      <p className="flex items-center gap-3 text-caption text-ink-subtle" role="separator">
        <span className="h-px flex-1 bg-hairline" />
        {t.common.or}
        <span className="h-px flex-1 bg-hairline" />
      </p>

      <form action={emailAction} className="flex flex-col gap-4" noValidate={false}>
        {next && <input type="hidden" name="next" value={next} />}
        <TextField
          name="email"
          type="email"
          label={t.common.email}
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={emailDefault}
          disabled={off}
        />
        <TextField
          name="password"
          type="password"
          label={t.common.password}
          autoComplete="current-password"
          required
          disabled={off}
          showLabel={t.common.showPassword}
          hideLabel={t.common.hidePassword}
        />
        <SubmitButton
          variant="secondary"
          loadingLabel={t.common.working}
          disabled={off}
          forcePending={status === 'loading'}
        >
          {L.submit}
        </SubmitButton>
      </form>

      <Link href={forgotHref} className={`${buttonClass('ghost')} self-start`}>
        {L.forgot}
      </Link>

      <p className="flex flex-wrap items-center gap-x-2 text-ui text-ink-muted">
        {L.noAccount}
        <Link
          href={next ? `/signup?${new URLSearchParams({ next }).toString()}` : '/signup'}
          className={buttonClass('ghost')}
        >
          {L.signupLink}
        </Link>
      </p>
    </AuthShell>
  );
}
