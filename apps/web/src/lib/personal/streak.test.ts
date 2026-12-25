import { describe, expect, it } from 'vitest';
import { addDays, computeStreak, dhakaKey } from './streak';

const set = (...keys: string[]) => new Set(keys);
const T = '2026-03-20';
const d = (n: number) => addDays(T, n);

describe('dhakaKey (PRD C.10: Asia/Dhaka calendar days)', () => {
  it('23:50 and 00:10 Dhaka time are two different days', () => {
    // 23:50 Dhaka = 17:50 UTC the same date; 00:10 Dhaka next day = 18:10 UTC.
    expect(dhakaKey(new Date('2026-03-19T17:50:00Z'))).toBe('2026-03-19');
    expect(dhakaKey(new Date('2026-03-19T18:10:00Z'))).toBe('2026-03-20');
  });
});

describe('computeStreak', () => {
  it('is 0 with no goal day', () => {
    expect(computeStreak(set(), T)).toMatchObject({
      days: 0,
      freezeUsedOn: null,
      freezeAvailable: true,
    });
  });
  it('counts today once it is met', () => {
    expect(computeStreak(set(T, d(-1), d(-2)), T).days).toBe(3);
  });
  it('does not treat an unmet today as a miss', () => {
    expect(computeStreak(set(d(-1), d(-2)), T).days).toBe(2);
  });
  it('forgives one missed day, automatically', () => {
    const s = computeStreak(set(T, d(-2), d(-3)), T);
    expect(s.days).toBe(3);
    expect(s.freezeUsedOn).toBe(d(-1));
    expect(s.freezeAvailable).toBe(false);
  });
  it('two missed days in a row end the streak', () => {
    expect(computeStreak(set(T, d(-3), d(-4)), T).days).toBe(1);
  });
  it('a second miss within 14 days of the first ends it; 14 days apart it is forgiven', () => {
    // misses at d(-1) and d(-5): 4 days apart, the older one ends the streak.
    expect(computeStreak(set(T, d(-2), d(-3), d(-4), d(-6)), T).days).toBe(4);
    // misses at d(-1) and d(-15): 14 days apart, both forgiven.
    const met = [T, ...Array.from({ length: 13 }, (_, i) => d(-2 - i)), d(-16)];
    expect(computeStreak(new Set(met), T).days).toBe(15);
  });
  it('a miss with nothing met before it is not a bridge', () => {
    expect(computeStreak(set(T), T).days).toBe(1);
  });
  it('the freeze is available again once the last one is 14 days old', () => {
    expect(computeStreak(set(d(-14), d(-16)), d(0)).freezeAvailable).toBe(true);
  });
});
