import { VerifyView } from '@/components/auth/verify-view';
import { getDict } from '@/i18n';
import { currentSession } from '@/lib/auth/guards';
import { verifyStatusFrom } from '@/lib/auth/ui-status';
import { resendVerificationAction } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string }>;
}) {
  const q = await searchParams;
  const session = await currentSession();
  return (
    <VerifyView
      t={getDict('bn')}
      status={verifyStatusFrom(q, session ? { emailVerified: session.user.emailVerified } : null)}
      resendAction={resendVerificationAction}
    />
  );
}
