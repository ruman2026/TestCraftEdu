'use server';

import { APIError } from 'better-auth/api';
import { isStaff } from '@hsc/db';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import { getLogger } from '@/lib/logger';
import { safeNextPath } from '@/lib/auth/access';
import { AUTH_ERROR } from '@/lib/auth/config';
import { revokeOwnSession } from '@/lib/auth/devices';
import { DomainError } from '@/lib/auth/errors';
import { currentSession, requirePageAccess } from '@/lib/auth/guards';
import { getAuthGuard } from '@/lib/auth/guard-instance';
import { getAuth } from '@/lib/auth/instance';

// Server actions are public POST endpoints: every one validates with Zod and authorizes (or is a
// documented guest action) before touching data. Failures redirect to a status in the query string
// (post/redirect/get), so the pages work without JavaScript and never echo user input or emails.

const text = (max: number) => z.string().max(max);
const loginSchema = z.object({
  email: text(254).trim().toLowerCase().pipe(z.email()),
  password: text(256).min(1),
  next: text(512).optional(),
});
const emailSchema = z.object({ email: text(254).trim().toLowerCase().pipe(z.email()) });
const resetSchema = z.object({
  token: text(512).min(1),
  newPassword: text(256),
  confirm: text(256),
});

function field(fd: FormData, key: string): string | undefined {
  const v = fd.get(key);
  return typeof v === 'string' ? v : undefined;
}

function withNext(path: string, params: Record<string, string>, next?: string): string {
  const q = new URLSearchParams(params);
  if (next) q.set('next', safeNextPath(next, '/'));
  return `${path}?${q.toString()}`;
}

/** Where to go after a sign-in with no explicit destination: staff land on /admin, students on /. */
async function defaultLanding(userId: string): Promise<string> {
  const roles = (
    await getPrisma().userRole.findMany({ where: { userId }, select: { role: true } })
  ).map((r) => r.role);
  return isStaff(roles) ? '/admin' : '/';
}

export async function signInEmailAction(fd: FormData): Promise<void> {
  const next = field(fd, 'next');
  const parsed = loginSchema.safeParse({
    email: field(fd, 'email'),
    password: field(fd, 'password'),
    next,
  });
  if (!parsed.success) redirect(withNext('/login', { status: 'invalid' }, next));
  const { email, password } = parsed.data;
  const h = await headers();

  const limited = getAuthGuard().limit('signin', h, email);
  if (!limited.allowed) redirect(withNext('/login', { status: 'rate-limited' }, next));

  let userId: string;
  try {
    const res = await getAuth().api.signInEmail({ headers: h, body: { email, password } });
    userId = res.user.id;
  } catch (e) {
    const code =
      e instanceof APIError ? (e.body as { code?: string } | undefined)?.code : undefined;
    if (code === AUTH_ERROR.ACCOUNT_SUSPENDED)
      redirect(withNext('/login', { status: 'suspended' }, next));
    if (code === AUTH_ERROR.PASSWORD_RESET_REQUIRED)
      redirect(withNext('/login', { status: 'reset-required' }, next));
    const status = e instanceof APIError && e.statusCode < 500 ? 'invalid' : 'error';
    if (status === 'error') getLogger().error('auth.signin_action_failed');
    redirect(withNext('/login', { status }, next));
  }
  redirect(next ? safeNextPath(next, '/') : await defaultLanding(userId));
}

export async function signInGoogleAction(fd: FormData): Promise<void> {
  const next = field(fd, 'next');
  const dest = safeNextPath(next, '/');
  const h = await headers();
  const limited = getAuthGuard().limit('signin', h, null);
  if (!limited.allowed) redirect(withNext('/login', { status: 'rate-limited' }, next));
  let url: string | undefined;
  try {
    const res = await getAuth().api.signInSocial({
      headers: h,
      body: { provider: 'google', callbackURL: dest, errorCallbackURL: '/login' },
    });
    url = res.url;
  } catch {
    // Google not configured, or Better Auth refused: show the generic message.
    redirect(withNext('/login', { status: 'error' }, next));
  }
  if (!url) redirect(withNext('/login', { status: 'error' }, next));
  redirect(url);
}

/** Always answers "sent": the response never reveals whether the address has an account. */
export async function requestResetAction(fd: FormData): Promise<void> {
  const parsed = emailSchema.safeParse({ email: field(fd, 'email') });
  if (!parsed.success) redirect('/forgot-password?status=sent');
  const h = await headers();
  const limited = getAuthGuard().limit('reset', h, parsed.data.email);
  if (!limited.allowed) redirect('/forgot-password?status=rate-limited');
  try {
    await getAuth().api.requestPasswordReset({
      headers: h,
      body: { email: parsed.data.email, redirectTo: '/reset-password' },
    });
  } catch {
    getLogger().error('auth.reset_request_failed');
    redirect('/forgot-password?status=error');
  }
  redirect('/forgot-password?status=sent');
}

export async function resetPasswordAction(fd: FormData): Promise<void> {
  const parsed = resetSchema.safeParse({
    token: field(fd, 'token'),
    newPassword: field(fd, 'newPassword'),
    confirm: field(fd, 'confirm'),
  });
  if (!parsed.success) redirect('/reset-password?status=expired');
  const { token, newPassword, confirm } = parsed.data;
  const back = (status: string) =>
    `/reset-password?${new URLSearchParams({ token, status }).toString()}`;
  if (newPassword !== confirm) redirect(back('mismatch'));
  const h = await headers();
  const limited = getAuthGuard().limit('reset', h, null);
  if (!limited.allowed) redirect(back('error'));
  try {
    await getAuth().api.resetPassword({ headers: h, body: { token, newPassword } });
  } catch (e) {
    const code =
      e instanceof APIError ? (e.body as { code?: string } | undefined)?.code : undefined;
    if (code === AUTH_ERROR.PASSWORD_TOO_SHORT_STAFF) redirect(back('too-short-staff'));
    if (code === 'PASSWORD_TOO_SHORT') redirect(back('too-short'));
    if (code === 'INVALID_TOKEN') redirect('/reset-password?status=expired');
    redirect(back('error'));
  }
  redirect('/reset-password?status=success');
}

/** Needs a session: a new link goes only to the signed-in user's own address. */
export async function resendVerificationAction(): Promise<void> {
  const s = await currentSession();
  if (!s) redirect('/login?next=%2Fverify-email');
  const user = await getPrisma().user.findUnique({
    where: { id: s.user.id },
    select: { email: true },
  });
  if (!user) redirect('/login');
  const h = await headers();
  const limited = getAuthGuard().limit('verify', h, user.email);
  if (!limited.allowed) redirect('/verify-email?status=rate-limited');
  try {
    await getAuth().api.sendVerificationEmail({
      headers: h,
      body: { email: user.email, callbackURL: '/verify-email?status=ok' },
    });
  } catch {
    redirect('/verify-email?error=send_failed');
  }
  redirect('/verify-email?status=resent');
}

export async function signOutAction(): Promise<void> {
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch {
    // Already signed out or session gone: the goal (no session) holds either way.
  }
  redirect('/login');
}

/** OV-06 confirm. Ownership is enforced in the query; revoking the current device signs out here too. */
export async function revokeDeviceAction(fd: FormData): Promise<void> {
  const session = await requirePageAccess('session.manage', {
    nextPath: '/me/devices',
    resource: (id) => ({ ownerId: id }),
  });
  const id = z.string().uuid().safeParse(field(fd, 'sessionId'));
  if (!id.success) redirect('/me/devices');
  try {
    await revokeOwnSession(getPrisma(), session.user, id.data);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    redirect('/me/devices'); // unknown or foreign id: same answer as success (no oracle)
  }
  if (id.data === session.sessionId) redirect('/login');
  redirect('/me/devices?notice=signed-out');
}
