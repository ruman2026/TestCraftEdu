import Link from 'next/link';
import type { Dict } from '@/i18n';
import { AuthShell, PageTitle } from '@/components/layout/auth-shell';
import { Banner } from '@/components/ui/banner';
import { buttonClass } from '@/components/ui/button';
import { SubmitButton } from '@/components/ui/submit-button';
import { TextField } from '@/components/ui/text-field';

export type ForgotStatus = 'idle' | 'loading' | 'success' | 'rate-limited' | 'error';

/** AUTH-03. The success text is the same whether or not the account exists. */
export function ForgotView({
  t,
  status,
  offline,
  action,
}: {
  t: Dict;
  status: ForgotStatus;
  offline?: boolean;
  action?: (formData: FormData) => void | Promise<void>;
}) {
  const off = !!offline;
  return (
    <AuthShell t={t}>
      <div className="flex flex-col gap-2">
        <PageTitle>{t.forgot.title}</PageTitle>
        <p className="text-ui text-ink-muted">{t.forgot.help}</p>
      </div>
      {off && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
      {status === 'rate-limited' && <Banner tone="warning">{t.common.rateLimited}</Banner>}
      {status === 'error' && <Banner tone="error">{t.system.error.title}</Banner>}
      {status === 'success' && <Banner tone="success">{t.forgot.success}</Banner>}
      <form action={action} className="flex flex-col gap-4">
        <TextField
          name="email"
          type="email"
          label={t.common.email}
          autoComplete="email"
          inputMode="email"
          required
          disabled={off}
        />
        <SubmitButton
          loadingLabel={t.common.working}
          disabled={off}
          forcePending={status === 'loading'}
        >
          {t.forgot.submit}
        </SubmitButton>
      </form>
      <Link href="/login" className={`${buttonClass('ghost')} self-start`}>
        {t.common.backToSignIn}
      </Link>
    </AuthShell>
  );
}
