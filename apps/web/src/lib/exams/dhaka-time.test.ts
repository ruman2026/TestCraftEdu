import { describe, expect, it } from 'vitest';
import { dhakaLocalToIso, isoToDhakaLocal } from './dhaka-time';

describe('Dhaka time helpers (ADM-24 window fields)', () => {
  it('reads a form value as UTC+6 and round-trips', () => {
    const iso = dhakaLocalToIso('2027-01-15T21:00');
    expect(iso).toBe('2027-01-15T21:00:00+06:00');
    expect(new Date(iso as string).toISOString()).toBe('2027-01-15T15:00:00.000Z');
    expect(isoToDhakaLocal('2027-01-15T15:00:00.000Z')).toBe('2027-01-15T21:00');
  });
  it('empty means not set; garbage is invalid', () => {
    expect(dhakaLocalToIso('')).toBeNull();
    expect(isoToDhakaLocal(null)).toBe('');
    expect(dhakaLocalToIso('tomorrow')).toBeUndefined();
    expect(dhakaLocalToIso('2027-13-40T99:00')).toBeUndefined();
  });
  it('crosses midnight correctly', () => {
    expect(isoToDhakaLocal('2027-01-15T19:30:00.000Z')).toBe('2027-01-16T01:30');
  });
});
