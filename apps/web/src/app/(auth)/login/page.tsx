import { redirect } from 'next/navigation';
import { LoginView } from '@/components/auth/login-view';
import { getDict } from '@/i18n';
import { safeNextPath } from '@/lib/auth/access';
import { currentSession } from '@/lib/auth/guards';
import { loginStatusFrom } from '@/lib/auth/ui-status';
import { getEnv } from '@/lib/env';
import { signInEmailAction, signInGoogleAction } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const next = q.next ? safeNextPath(q.next, '') || undefined : undefined;
  if (await currentSession()) redirect(next ?? '/');
  return (
    <LoginView
      t={getDict('bn')}
      status={loginStatusFrom(q)}
      supportContact={getEnv().SUPPORT_CONTACT}
      next={next}
      emailAction={signInEmailAction}
      googleAction={signInGoogleAction}
    />
  );
}
