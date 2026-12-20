import { describe, expect, it } from 'vitest';
import { StaffLoginFailureCounter } from './staff-failures';

describe('StaffLoginFailureCounter (PRD L.12)', () => {
  it('alerts on the 6th failure inside 15 minutes, not before', () => {
    const t = 0;
    const c = new StaffLoginFailureCounter(() => t);
    const results = Array.from({ length: 6 }, () => c.record('u'));
    expect(results.map((r) => r.alert)).toEqual([false, false, false, false, false, true]);
    expect(results[5]?.count).toBe(6);
  });

  it('failures older than 15 minutes fall out of the window', () => {
    let t = 0;
    const c = new StaffLoginFailureCounter(() => t);
    for (let i = 0; i < 5; i++) c.record('u');
    t = 15 * 60_000 + 1;
    expect(c.record('u')).toEqual({ count: 1, alert: false });
  });

  it('counts users independently', () => {
    const c = new StaffLoginFailureCounter(() => 0);
    for (let i = 0; i < 5; i++) c.record('a');
    expect(c.record('b').count).toBe(1);
  });
});
