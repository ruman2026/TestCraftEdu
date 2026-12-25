import { describe, expect, it } from 'vitest';
import { dhakaDayKey, dhakaDayStart } from './dhaka-day';

describe('Dhaka day (UTC+6)', () => {
  it('the day rolls over at 18:00 UTC', () => {
    expect(dhakaDayKey(new Date('2027-01-10T17:59:59Z'))).toBe('2027-01-10');
    expect(dhakaDayKey(new Date('2027-01-10T18:00:00Z'))).toBe('2027-01-11');
  });
  it('dhakaDayStart is the preceding Dhaka midnight', () => {
    expect(dhakaDayStart(new Date('2027-01-10T04:00:00Z')).toISOString()).toBe(
      '2027-01-09T18:00:00.000Z',
    );
    expect(dhakaDayStart(new Date('2027-01-10T18:00:00Z')).toISOString()).toBe(
      '2027-01-10T18:00:00.000Z',
    );
  });
});
