import type { LoginStatus } from '@/components/auth/login-view';
import type { ResetStatus } from '@/components/auth/reset-view';
import type { VerifyStatus } from '@/components/auth/verify-view';

/** Query-string -> view status. Unknown values fall back to the neutral state (never reflect input). */
const LOGIN: readonly LoginStatus[] = [
  'invalid',
  'suspended',
  'account-not-linked',
  'reset-required',
  'rate-limited',
  'error',
];

export function loginStatusFrom(q: { status?: string; error?: string }): LoginStatus {
  // Better Auth redirects OAuth failures here as ?error=account_not_linked (OAUTH_LINK_ERROR).
  if (q.error === 'account_not_linked' || q.error === 'OAUTH_LINK_ERROR')
    return 'account-not-linked';
  if (q.error) return 'error';
  return LOGIN.find((s) => s === q.status) ?? 'idle';
}

const RESET: readonly ResetStatus[] = [
  'success',
  'mismatch',
  'too-short',
  'too-short-staff',
  'error',
];

export function resetStatusFrom(q: {
  status?: string;
  error?: string;
  token?: string;
}): ResetStatus {
  if (q.error) return 'expired'; // INVALID_TOKEN from Better Auth
  if (q.status === 'success') return 'success';
  if (q.status === 'expired') return 'expired';
  if (!q.token) return 'expired'; // no token at all is the same dead end
  return RESET.find((s) => s === q.status) ?? 'idle';
}

export function verifyStatusFrom(
  q: { status?: string; error?: string },
  signedIn: { emailVerified: boolean } | null,
): VerifyStatus {
  if (q.error) return 'expired';
  if (q.status === 'ok') return 'success';
  if (q.status === 'resent') return 'resent';
  if (q.status === 'rate-limited') return 'rate-limited';
  // Visiting without a link: verified users see success, everyone else can request a new link.
  return signedIn?.emailVerified ? 'success' : 'expired';
}
