import { ResetView } from '@/components/auth/reset-view';
import { getDict } from '@/i18n';
import { resetStatusFrom } from '@/lib/auth/ui-status';
import { resetPasswordAction } from '../actions';

export const dynamic = 'force-dynamic';
// The token is in the URL: never send it onward in a Referer header.
export const metadata = { robots: { index: false }, referrer: 'no-referrer' as const };

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string; error?: string }>;
}) {
  const q = await searchParams;
  return (
    <ResetView
      t={getDict('bn')}
      status={resetStatusFrom(q)}
      token={q.token}
      action={resetPasswordAction}
    />
  );
}
