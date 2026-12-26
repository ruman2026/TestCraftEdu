import { describe, expect, it } from 'vitest';
import { limitsOf } from './effective';

// P2-S10a: PRACTICE_CHECKS_PER_DAY was added after the plans were created. A plan without the row must not turn into
// "20 a day" for a paying student, and Free keeps the seed number.
describe('limitsOf: a plan with no row for a newer feature', () => {
  it('Free falls back to 20 checks a day', () => {
    expect(limitsOf({ isFree: true, limits: [] }).PRACTICE_CHECKS_PER_DAY).toEqual({
      limitValue: 20,
      period: 'DAY',
      enabled: true,
    });
  });

  it('a paid plan with no row is unlimited, never the Free number', () => {
    expect(limitsOf({ isFree: false, limits: [] }).PRACTICE_CHECKS_PER_DAY).toMatchObject({
      limitValue: null,
      enabled: true,
    });
  });

  it('a stored row always wins, for Free and for paid plans', () => {
    const row = {
      featureKey: 'PRACTICE_CHECKS_PER_DAY' as const,
      limitValue: 5,
      period: 'DAY' as const,
      enabled: true,
    };
    expect(limitsOf({ isFree: true, limits: [row] }).PRACTICE_CHECKS_PER_DAY).toMatchObject({
      limitValue: 5,
    });
    expect(limitsOf({ isFree: false, limits: [row] }).PRACTICE_CHECKS_PER_DAY).toMatchObject({
      limitValue: 5,
    });
    expect(
      limitsOf({ isFree: false, limits: [{ ...row, limitValue: null, enabled: false }] })
        .PRACTICE_CHECKS_PER_DAY,
    ).toMatchObject({ limitValue: null, enabled: false });
  });
});
