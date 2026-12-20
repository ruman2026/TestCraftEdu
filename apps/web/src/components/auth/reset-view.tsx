import Link from 'next/link';
import type { Dict } from '@/i18n';
import { AuthShell, PageTitle } from '@/components/layout/auth-shell';
import { Banner } from '@/components/ui/banner';
import { buttonClass, LinkButton } from '@/components/ui/button';
import { SubmitButton } from '@/components/ui/submit-button';
import { TextField } from '@/components/ui/text-field';

export type ResetStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'expired'
  | 'mismatch'
  | 'too-short'
  | 'too-short-staff'
  | 'error';

/** AUTH-04. `expired` also covers an invalid token (UI_PAGE_INVENTORY: "Invalid token → expired-link state"). */
export function ResetView({
  t,
  status,
  offline,
  token,
  action,
}: {
  t: Dict;
  status: ResetStatus;
  offline?: boolean;
  token?: string;
  action?: (formData: FormData) => void | Promise<void>;
}) {
  const off = !!offline;
  if (status === 'expired') {
    return (
      <AuthShell t={t}>
        <PageTitle>{t.reset.title}</PageTitle>
        <Banner tone="error">{t.reset.expired}</Banner>
        <LinkButton href="/forgot-password">{t.reset.requestAgain}</LinkButton>
      </AuthShell>
    );
  }
  if (status === 'success') {
    return (
      <AuthShell t={t}>
        <PageTitle>{t.reset.title}</PageTitle>
        <Banner tone="success">{t.reset.success}</Banner>
        <LinkButton href="/login">{t.common.signInAction}</LinkButton>
      </AuthShell>
    );
  }
  const fieldError =
    status === 'mismatch'
      ? t.reset.mismatch
      : status === 'too-short'
        ? t.reset.tooShort
        : status === 'too-short-staff'
          ? t.reset.tooShortStaff
          : undefined;
  return (
    <AuthShell t={t}>
      <PageTitle>{t.reset.title}</PageTitle>
      {off && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
      {status === 'error' && <Banner tone="error">{t.system.error.title}</Banner>}
      <form action={action} className="flex flex-col gap-4">
        {token && <input type="hidden" name="token" value={token} />}
        <TextField
          name="newPassword"
          type="password"
          label={t.reset.newPassword}
          helper={t.reset.hint}
          error={status === 'too-short' || status === 'too-short-staff' ? fieldError : undefined}
          autoComplete="new-password"
          required
          disabled={off}
          showLabel={t.common.showPassword}
          hideLabel={t.common.hidePassword}
        />
        <TextField
          name="confirm"
          type="password"
          label={t.reset.confirm}
          error={status === 'mismatch' ? fieldError : undefined}
          autoComplete="new-password"
          required
          disabled={off}
          showLabel={t.common.showPassword}
          hideLabel={t.common.hidePassword}
        />
        <SubmitButton
          loadingLabel={t.common.working}
          disabled={off}
          forcePending={status === 'loading'}
        >
          {t.reset.submit}
        </SubmitButton>
      </form>
      <Link href="/login" className={`${buttonClass('ghost')} self-start`}>
        {t.common.backToSignIn}
      </Link>
    </AuthShell>
  );
}
