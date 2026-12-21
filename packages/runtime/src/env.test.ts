import { describe, expect, it } from 'vitest';
import { baseEnvSchema, parseAssetStoreEnv, parseEnv, webEnvSchema, workerEnvSchema } from './env';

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

describe('image storage env', () => {
  const r2 = {
    R2_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    R2_ACCESS_KEY_ID: 'id',
    R2_SECRET_ACCESS_KEY: 'key',
    R2_MEDIA_BUCKET: 'media',
    R2_PRIVATE_BUCKET: 'private',
  };

  it('uses a directory in development, and needs all R2 settings or none', () => {
    expect(parseAssetStoreEnv({})).toEqual({ r2: null, dir: undefined });
    expect(() => parseAssetStoreEnv({ R2_ENDPOINT: r2.R2_ENDPOINT })).toThrow(/R2_MEDIA_BUCKET/);
    expect(parseAssetStoreEnv(r2).r2?.region).toBe('auto');
  });

  it('production has no filesystem fallback', () => {
    expect(() => parseAssetStoreEnv({ NODE_ENV: 'production' })).toThrow(/R2_ENDPOINT/);
    expect(parseAssetStoreEnv({ NODE_ENV: 'production', ...r2 }).r2?.mediaBucket).toBe('media');
  });
});

describe('alert env', () => {
  const base = { DATABASE_URL: 'postgresql://u:p@h:5432/d' };
  const bot = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' };

  it('takes both Telegram settings or neither, and production needs both', () => {
    expect(parseEnv(workerEnvSchema, base).TELEGRAM_API_BASE).toBe('https://api.telegram.org');
    expect(parseEnv(workerEnvSchema, { ...base, ...bot }).TELEGRAM_CHAT_ID).toBe('1');
    expect(() => parseEnv(workerEnvSchema, { ...base, TELEGRAM_BOT_TOKEN: 't' })).toThrow(
      /TELEGRAM_CHAT_ID/,
    );
    expect(() => parseEnv(workerEnvSchema, { ...base, NODE_ENV: 'production' })).toThrow(
      /TELEGRAM_BOT_TOKEN/,
    );
  });
});
