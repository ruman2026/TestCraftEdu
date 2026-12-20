import { describe, expect, it } from 'vitest';
import { hashIp, maskForAudit } from './audit';
import { generateReferenceCode, REFERENCE_CODE_PATTERN } from './reference-code';
import { highestRole, isStaff } from './roles';

describe('maskForAudit', () => {
  it('redacts secret-looking keys at any depth and keeps the rest', () => {
    const m = maskForAudit({
      role: 'ADMIN',
      password: 'p',
      nested: { accessToken: 't', passwordHash: 'h', ok: 1 },
    });
    expect(m).toEqual({
      role: 'ADMIN',
      password: '[Redacted]',
      nested: { accessToken: '[Redacted]', passwordHash: '[Redacted]', ok: 1 },
    });
  });
  it('returns null for null/undefined', () => {
    expect(maskForAudit(undefined)).toBeNull();
    expect(maskForAudit(null)).toBeNull();
  });
});

describe('hashIp', () => {
  it('is deterministic, keyed and never contains the IP', () => {
    const a = hashIp('203.0.113.9', 'k'.repeat(32));
    expect(a).toBe(hashIp('203.0.113.9', 'k'.repeat(32)));
    expect(a).not.toBe(hashIp('203.0.113.9', 'j'.repeat(32)));
    expect(a).not.toContain('203');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('referenceCode', () => {
  it('matches the 6-char Crockford pattern with no ambiguous letters', () => {
    for (let i = 0; i < 500; i++) {
      const c = generateReferenceCode();
      expect(c).toMatch(REFERENCE_CODE_PATTERN);
      expect(c).not.toMatch(/[ILOU]/);
    }
  });
});

describe('roles', () => {
  it('staff = editor, content admin, admin, super admin; teacher is not staff', () => {
    expect(isStaff(['STUDENT'])).toBe(false);
    expect(isStaff(['STUDENT', 'TEACHER'])).toBe(false);
    expect(isStaff(['STUDENT', 'CONTENT_EDITOR'])).toBe(true);
  });
  it('highestRole picks by rank', () => {
    expect(highestRole(['STUDENT', 'ADMIN', 'CONTENT_ADMIN'])).toBe('ADMIN');
    expect(highestRole([])).toBeNull();
  });
});
