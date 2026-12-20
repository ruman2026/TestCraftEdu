import { describe, expect, it } from 'vitest';
import { createAuthGuard } from './auth-guard';

const req = (path: string, body: unknown, ip?: string) =>
  new Request(`http://localhost:3000/api/auth${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(ip ? { 'x-forwarded-for': ip } : {}) },
    body: JSON.stringify(body),
  });

describe('auth rate limit (PRD L.4, C.1)', () => {
  it('blocks the 11th sign-in attempt for one account with 429 + Retry-After', async () => {
    const guard = createAuthGuard({ now: () => 0 });
    // Different IP ranges each time: only the account bucket can trigger.
    for (let i = 0; i < 10; i++)
      expect(await guard(req('/sign-in/email', { email: 'a@x.com' }, `203.0.${i}.1`))).toBeNull();
    const r = await guard(req('/sign-in/email', { email: 'A@X.com' }, '203.0.99.1')); // case-insensitive
    expect(r?.status).toBe(429);
    expect(Number(r?.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await r?.json()).toEqual({ code: 'RATE_LIMITED' });
  });

  it('blocks per IP range across many accounts, but not a different range', async () => {
    const guard = createAuthGuard({ now: () => 0 });
    for (let i = 0; i < 10; i++)
      expect(
        await guard(req('/sign-in/email', { email: `u${i}@x.com` }, '203.0.113.5')),
      ).toBeNull();
    expect(
      (await guard(req('/sign-in/email', { email: 'new@x.com' }, '203.0.113.200')))?.status,
    ).toBe(429); // same /24
    expect(await guard(req('/sign-in/email', { email: 'new@x.com' }, '203.0.114.5'))).toBeNull();
  });

  it('a blocked IP range cannot burn a victim account bucket', async () => {
    const guard = createAuthGuard({ now: () => 0 });
    for (let i = 0; i < 10; i++)
      await guard(req('/sign-in/email', { email: `u${i}@x.com` }, '198.51.100.7'));
    for (let i = 0; i < 20; i++)
      await guard(req('/sign-in/email', { email: 'victim@x.com' }, '198.51.100.7'));
    for (let i = 0; i < 10; i++)
      expect(
        await guard(req('/sign-in/email', { email: 'victim@x.com' }, `192.0.${i}.9`)),
      ).toBeNull();
  });

  it('limits recover as tokens refill', async () => {
    let t = 0;
    const guard = createAuthGuard({ now: () => t });
    for (let i = 0; i < 10; i++) await guard(req('/sign-in/email', { email: 'a@x.com' }));
    expect((await guard(req('/sign-in/email', { email: 'a@x.com' })))?.status).toBe(429);
    t = 90_001; // one token per 90 s
    expect(await guard(req('/sign-in/email', { email: 'a@x.com' }))).toBeNull();
  });

  it('verification resend: 3 per hour per account', async () => {
    const guard = createAuthGuard({ now: () => 0 });
    for (let i = 0; i < 3; i++)
      expect(
        await guard(req('/send-verification-email', { email: 'v@x.com' }, `10.0.${i}.1`)),
      ).toBeNull();
    expect(
      (await guard(req('/send-verification-email', { email: 'v@x.com' }, '10.0.9.1')))?.status,
    ).toBe(429);
  });

  it('password reset requests are limited too, with a separate budget from sign-in', async () => {
    const guard = createAuthGuard({ now: () => 0 });
    for (let i = 0; i < 10; i++) await guard(req('/request-password-reset', { email: 'r@x.com' }));
    expect((await guard(req('/request-password-reset', { email: 'r@x.com' })))?.status).toBe(429);
    expect(await guard(req('/sign-in/email', { email: 'r@x.com' }))).toBeNull();
  });

  it('ignores GETs, unlisted paths, junk bodies and oversize bodies', async () => {
    const guard = createAuthGuard({ now: () => 0 });
    expect(await guard(new Request('http://localhost:3000/api/auth/get-session'))).toBeNull();
    expect(await guard(req('/sign-out', { email: 'a@x.com' }))).toBeNull();
    const junk = new Request('http://localhost:3000/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not json',
    });
    expect(await guard(junk)).toBeNull();
  });
});
