import Link from 'next/link';
import { formatCount, type Dict } from '@/i18n';
import { AuthShell, PageTitle } from '@/components/layout/auth-shell';
import { Banner } from '@/components/ui/banner';
import { buttonClass } from '@/components/ui/button';
import { GoogleIcon } from '@/components/ui/icons';
import { SelectField } from '@/components/ui/select-field';
import { SubmitButton } from '@/components/ui/submit-button';
import { TextField } from '@/components/ui/text-field';

/** Every state AUTH-02 can be in (UI_PAGE_INVENTORY AUTH-02, PRD C.1). */
export type SignupStatus =
  'idle' | 'loading' | 'invalid' | 'exists' | 'weak-password' | 'rate-limited' | 'error';

export interface SignupViewProps {
  t: Dict;
  status: SignupStatus;
  offline?: boolean;
  /** Already passed through safeNextPath by the page; carried to the actions as a hidden field. */
  next?: string;
  /** First selectable HSC year (the page passes the current year; fixed in the gallery). */
  fromYear: number;
  /** Server actions. Absent in the preview gallery. */
  emailAction?: (formData: FormData) => void | Promise<void>;
  googleAction?: (formData: FormData) => void | Promise<void>;
}

/**
 * AUTH-02 `/signup`: Google first, then the email form (display name, email, password, optional HSC year). Group
 * (Science) and version (Bengali) are defaults, stated once, not asked (C.1). Same centred column as AUTH-01.
 */
export function SignupView({
  t,
  status,
  offline,
  next,
  fromYear,
  emailAction,
  googleAction,
}: SignupViewProps) {
  const S = t.signup;
  const off = !!offline;
  const loginHref = next ? `/login?${new URLSearchParams({ next }).toString()}` : '/login';
  const years = [
    { value: '', label: S.hscYearNone },
    ...Array.from({ length: 5 }, (_, i) => fromYear - 1 + i).map((y) => ({
      value: String(y),
      label: formatCount(y, 'bn'),
    })),
  ];
  return (
    <AuthShell t={t}>
      <div className="flex flex-col gap-2">
        <PageTitle>{S.title}</PageTitle>
        <p className="text-ui text-ink-muted">{S.valueLine}</p>
      </div>

      {off && <Banner tone="offline">{S.offline}</Banner>}
      {status === 'invalid' && <Banner tone="error">{S.invalid}</Banner>}
      {status === 'weak-password' && <Banner tone="error">{S.weakPassword}</Banner>}
      {status === 'rate-limited' && <Banner tone="warning">{t.common.rateLimited}</Banner>}
      {status === 'error' && <Banner tone="error">{S.genericError}</Banner>}
      {status === 'exists' && (
        <Banner
          tone="info"
          action={
            <Link href={loginHref} className="shrink-0 text-ui text-brand underline">
              {S.loginLink}
            </Link>
          }
        >
          {S.emailExists}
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
            {S.google}
          </span>
        </SubmitButton>
      </form>

      <p className="flex items-center gap-3 text-caption text-ink-subtle" role="separator">
        <span className="h-px flex-1 bg-hairline" />
        {t.common.or}
        <span className="h-px flex-1 bg-hairline" />
      </p>

      <form action={emailAction} className="flex flex-col gap-4">
        {next && <input type="hidden" name="next" value={next} />}
        <TextField
          name="displayName"
          label={S.displayName}
          autoComplete="name"
          maxLength={60}
          required
          disabled={off}
        />
        <TextField
          name="email"
          type="email"
          label={t.common.email}
          autoComplete="email"
          inputMode="email"
          required
          disabled={off}
        />
        <TextField
          name="password"
          type="password"
          label={t.common.password}
          autoComplete="new-password"
          minLength={8}
          required
          helper={S.passwordHint}
          disabled={off}
          showLabel={t.common.showPassword}
          hideLabel={t.common.hidePassword}
        />
        <SelectField
          name="hscYear"
          label={S.hscYear}
          options={years}
          defaultValue=""
          disabled={off}
        />
        <p className="text-caption text-ink-muted">{S.defaults}</p>
        <SubmitButton
          variant="secondary"
          loadingLabel={t.common.working}
          disabled={off}
          forcePending={status === 'loading'}
        >
          {S.submit}
        </SubmitButton>
      </form>

      <p className="flex flex-wrap items-center gap-x-2 text-ui text-ink-muted">
        {S.haveAccount}
        <Link href={loginHref} className={buttonClass('ghost')}>
          {S.loginLink}
        </Link>
      </p>
    </AuthShell>
  );
}
