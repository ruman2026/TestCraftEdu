import { describe, expect, it } from 'vitest';
import { computeEntitlementWindow } from './stacking';

// PRD I.6: startsAt = max(now, latest endsAt of active entitlements with the same or higher rank).
const NOW = new Date('2027-01-10T04:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const monthly = { rank: 10, durationDays: 30, fixedEndAt: null };

describe('computeEntitlementWindow', () => {
  it('starts now when nothing is active', () => {
    expect(computeEntitlementWindow(NOW, monthly, [])).toEqual({
      ok: true,
      startsAt: NOW,
      endsAt: day(30),
    });
  });

  it('a same-rank renewal starts when the running one ends (no overlap loss)', () => {
    expect(computeEntitlementWindow(NOW, monthly, [{ rank: 10, endsAt: day(12) }])).toEqual({
      ok: true,
      startsAt: day(12),
      endsAt: day(42),
    });
  });

  it('stacks after the LATEST same-or-higher-rank entitlement', () => {
    const w = computeEntitlementWindow(NOW, monthly, [
      { rank: 10, endsAt: day(5) },
      { rank: 20, endsAt: day(40) },
      { rank: 10, endsAt: day(12) },
    ]);
    expect(w).toMatchObject({ ok: true, startsAt: day(40), endsAt: day(70) });
  });

  it('a higher-rank plan bought over a lower one starts now', () => {
    const w = computeEntitlementWindow(NOW, { ...monthly, rank: 20 }, [
      { rank: 10, endsAt: day(20) },
    ]);
    expect(w).toMatchObject({ ok: true, startsAt: NOW, endsAt: day(30) });
  });

  it('an entitlement that already ended does not push the start', () => {
    expect(computeEntitlementWindow(NOW, monthly, [{ rank: 10, endsAt: day(-3) }])).toMatchObject({
      ok: true,
      startsAt: NOW,
    });
  });

  it('a fixed-date plan ends on that date', () => {
    const fixed = { rank: 10, durationDays: null, fixedEndAt: day(200) };
    expect(computeEntitlementWindow(NOW, fixed, [])).toMatchObject({ ok: true, endsAt: day(200) });
  });

  it('a fixed-date plan whose date is behind the start is blocked (before and after stacking)', () => {
    const fixed = { rank: 10, durationDays: null, fixedEndAt: day(20) };
    expect(computeEntitlementWindow(day(30), fixed, [])).toEqual({
      ok: false,
      code: 'FIXED_END_PASSED',
    });
    expect(computeEntitlementWindow(NOW, fixed, [{ rank: 10, endsAt: day(25) }])).toEqual({
      ok: false,
      code: 'FIXED_END_PASSED',
    });
  });

  it('a plan with no term is blocked', () => {
    expect(
      computeEntitlementWindow(NOW, { rank: 10, durationDays: null, fixedEndAt: null }, []),
    ).toEqual({
      ok: false,
      code: 'NO_TERM',
    });
  });
});
