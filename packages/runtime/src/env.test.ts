import { describe, expect, it } from 'vitest';
import { baseEnvSchema, parseEnv, workerEnvSchema } from './env';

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
