import { redirect } from 'next/navigation';
import { SignupView } from '@/components/auth/signup-view';
import { getDict } from '@/i18n';
import { safeNextPath } from '@/lib/auth/access';
import { currentSession } from '@/lib/auth/guards';
import { signupStatusFrom } from '@/lib/auth/ui-status';
import { signInGoogleAction, signUpEmailAction } from '../actions';

// AUTH-02 `/signup` (P2-S1d; PRD C.1). Per request (reads the session and the status query), so nothing is built at
// image-build time. Signed-in users go to their return URL. Not indexed (an account form, like /login).
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const next = q.next ? safeNextPath(q.next, '') || undefined : undefined;
  if (await currentSession()) redirect(next ?? '/');
  return (
    <SignupView
      t={getDict('bn')}
      status={signupStatusFrom(q)}
      next={next}
      fromYear={new Date().getFullYear()}
      emailAction={signUpEmailAction}
      googleAction={signInGoogleAction}
    />
  );
}
