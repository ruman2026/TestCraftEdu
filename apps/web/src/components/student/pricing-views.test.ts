import { describe, expect, it } from 'vitest';
import { percentOff } from './pricing-views';

// PUB-14: the "% ছাড়" pill is worked out from the two prices, never typed in, and never promises more than they show.
describe('percentOff', () => {
  it('floors the discount', () => {
    expect(percentOff(149, 199)).toBe(25); // 25.1 -> 25
    expect(percentOff(499, 699)).toBe(28); // 28.6 -> 28 (not 29)
    expect(percentOff(50, 100)).toBe(50);
  });

  it('is 0 when there is no real offer', () => {
    expect(percentOff(149, null)).toBe(0);
    expect(percentOff(149, undefined)).toBe(0);
    expect(percentOff(149, 149)).toBe(0);
    expect(percentOff(149, 100)).toBe(0);
  });

  it('never reads 100%', () => {
    expect(percentOff(0, 500)).toBe(99);
    expect(percentOff(1, 100000)).toBe(99);
  });
});
