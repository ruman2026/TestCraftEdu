import { describe, expect, it } from 'vitest';
import { loginStatusFrom, resetStatusFrom, verifyStatusFrom } from './ui-status';

describe('ui status mapping', () => {
  it('maps the Better Auth account-link error to the Bengali explanation state', () => {
    expect(loginStatusFrom({ error: 'account_not_linked' })).toBe('account-not-linked');
    expect(loginStatusFrom({ error: 'OAUTH_LINK_ERROR' })).toBe('account-not-linked');
    expect(loginStatusFrom({ error: 'something_else' })).toBe('error');
  });
  it('accepts only known login statuses', () => {
    expect(loginStatusFrom({ status: 'suspended' })).toBe('suspended');
    expect(loginStatusFrom({ status: '<script>' })).toBe('idle');
  });
  it('treats invalid, missing or expired reset tokens as the expired-link state', () => {
    expect(resetStatusFrom({ error: 'INVALID_TOKEN', token: 'x' })).toBe('expired');
    expect(resetStatusFrom({})).toBe('expired');
    expect(resetStatusFrom({ token: 't' })).toBe('idle');
    expect(resetStatusFrom({ token: 't', status: 'too-short-staff' })).toBe('too-short-staff');
    expect(resetStatusFrom({ status: 'success' })).toBe('success');
  });
  it('verify page: only a real callback shows success to an unverified visitor', () => {
    expect(verifyStatusFrom({ status: 'ok' }, null)).toBe('success');
    expect(verifyStatusFrom({ error: 'invalid_token' }, null)).toBe('expired');
    expect(verifyStatusFrom({}, null)).toBe('expired');
    expect(verifyStatusFrom({}, { emailVerified: true })).toBe('success');
    expect(verifyStatusFrom({}, { emailVerified: false })).toBe('expired');
  });
});
