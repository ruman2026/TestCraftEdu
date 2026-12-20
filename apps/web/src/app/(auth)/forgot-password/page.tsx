import { ForgotView, type ForgotStatus } from '@/components/auth/forgot-view';
import { getDict } from '@/i18n';
import { requestResetAction } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function ForgotPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const s: ForgotStatus =
    status === 'sent'
      ? 'success'
      : status === 'rate-limited'
        ? 'rate-limited'
        : status === 'error'
          ? 'error'
          : 'idle';
  return <ForgotView t={getDict('bn')} status={s} action={requestResetAction} />;
}
