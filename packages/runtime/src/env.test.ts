import { describe, expect, it } from 'vitest';
import { baseEnvSchema, parseEnv, webEnvSchema, workerEnvSchema } from './env';

describe('env validation', () => {
  it('accepts a valid env and applies defaults', () => {
    const e = parseEnv(baseEnvSchema, { DATABASE_URL: 'postgresql://u:p@h:5432/d' });
    expect(e.LOG_LEVEL).toBe('info');
    expect(e.NODE_ENV).toBe('development');
  });

  it('fails fast naming the variable but never its value', () => {
    expect(() => parseEnv(baseEnvSchema, { DATABASE_URL: 'not a url secret' })).toThrow(
      /DATABASE_URL/,
    );
    try {
      parseEnv(baseEnvSchema, { DATABASE_URL: 'not a url secret' });
    } catch (e) {
      expect(String(e)).not.toContain('secret');
    }
  });

  it('fails when DATABASE_URL is missing', () => {
    expect(() => parseEnv(baseEnvSchema, {})).toThrow(/DATABASE_URL/);
  });

  it('coerces and bounds the worker heartbeat interval', () => {
    const base = { DATABASE_URL: 'postgresql://u:p@h:5432/d' };
    expect(
      parseEnv(workerEnvSchema, { ...base, WORKER_HEARTBEAT_SECONDS: '10' })
        .WORKER_HEARTBEAT_SECONDS,
    ).toBe(10);
    expect(() => parseEnv(workerEnvSchema, { ...base, WORKER_HEARTBEAT_SECONDS: '1' })).toThrow();
  });
});

describe('P1-S2 env schemas', () => {
  const base = { DATABASE_URL: 'postgresql://u:p@h:5432/d' };

  it('worker: resend needs an API key; dev adapter is refused in production', () => {
    expect(() => parseEnv(workerEnvSchema, { ...base, EMAIL_PROVIDER: 'resend' })).toThrow(
      /EMAIL_API_KEY/,
    );
    expect(
      parseEnv(workerEnvSchema, { ...base, EMAIL_PROVIDER: 'resend', EMAIL_API_KEY: 'k' })
        .EMAIL_PROVIDER,
    ).toBe('resend');
    expect(() => parseEnv(workerEnvSchema, { ...base, NODE_ENV: 'production' })).toThrow(
      /EMAIL_PROVIDER/,
    );
  });

  it('web: requires 32+ char secrets and parses trusted origins', () => {
    const ok = {
      ...base,
      BETTER_AUTH_URL: 'https://example.com',
      BETTER_AUTH_SECRET: 's'.repeat(32),
      BETTER_AUTH_TRUSTED_ORIGINS: 'https://example.com, https://www.example.com',
      AUDIT_IP_HASH_SECRET: 'h'.repeat(32),
      SUPPORT_CONTACT: 'support@example.com',
    };
    expect(parseEnv(webEnvSchema, ok).BETTER_AUTH_TRUSTED_ORIGINS).toEqual([
      'https://example.com',
      'https://www.example.com',
    ]);
    expect(() => parseEnv(webEnvSchema, { ...ok, BETTER_AUTH_SECRET: 'short' })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });
});
