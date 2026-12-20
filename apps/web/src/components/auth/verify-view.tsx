import type { Dict } from '@/i18n';
import { AuthShell, PageTitle } from '@/components/layout/auth-shell';
import { Banner } from '@/components/ui/banner';
import { LinkButton } from '@/components/ui/button';
import { SpinnerIcon } from '@/components/ui/icons';
import { SubmitButton } from '@/components/ui/submit-button';

export type VerifyStatus =
  'verifying' | 'success' | 'expired' | 'resent' | 'rate-limited' | 'offline';

/** AUTH-05: a single message and one button. */
export function VerifyView({
  t,
  status,
  continueHref = '/',
  resendAction,
}: {
  t: Dict;
  status: VerifyStatus;
  continueHref?: string;
  resendAction?: (formData: FormData) => void | Promise<void>;
}) {
  return (
    <AuthShell t={t}>
      <PageTitle>{t.verify.title}</PageTitle>
      {status === 'verifying' && (
        <p role="status" className="flex items-center gap-2 text-ui text-ink-muted">
          <SpinnerIcon size={20} />
          {t.verify.verifying}
        </p>
      )}
      {status === 'success' && (
        <>
          <Banner tone="success">{t.verify.success}</Banner>
          <LinkButton href={continueHref}>{t.verify.continue}</LinkButton>
        </>
      )}
      {status === 'offline' && (
        <>
          <Banner tone="offline">{t.common.offlineBanner}</Banner>
          <LinkButton href={continueHref} variant="secondary">
            {t.common.retry}
          </LinkButton>
        </>
      )}
      {(status === 'expired' || status === 'resent' || status === 'rate-limited') && (
        <>
          {status === 'expired' && <Banner tone="error">{t.verify.expired}</Banner>}
          {status === 'resent' && <Banner tone="success">{t.verify.resent}</Banner>}
          {status === 'rate-limited' && <Banner tone="warning">{t.verify.resendLimit}</Banner>}
          <form action={resendAction}>
            <SubmitButton loadingLabel={t.common.working} disabled={status === 'rate-limited'}>
              {t.verify.resend}
            </SubmitButton>
          </form>
          {status === 'rate-limited' && (
            <p className="text-caption text-ink-muted">{t.verify.resendLimit}</p>
          )}
        </>
      )}
    </AuthShell>
  );
}
