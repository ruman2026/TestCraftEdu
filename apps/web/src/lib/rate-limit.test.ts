import { describe, expect, it } from 'vitest';
import { consumeAll, TokenBucketLimiter } from './rate-limit';

const MIN = 60_000;

describe('TokenBucketLimiter', () => {
  it('allows `capacity` requests then blocks with a Retry-After', () => {
    const t = 0;
    const l = new TokenBucketLimiter(10, 15 * MIN, 100, () => t);
    for (let i = 0; i < 10; i++) expect(l.consume('k').allowed).toBe(true);
    const r = l.consume('k');
    expect(r.allowed).toBe(false);
    expect(r.retryAfterSeconds).toBe(90); // one token per 90 s
  });

  it('refills over time', () => {
    let t = 0;
    const l = new TokenBucketLimiter(10, 15 * MIN, 100, () => t);
    for (let i = 0; i < 10; i++) l.consume('k');
    t = 90_000;
    expect(l.consume('k').allowed).toBe(true);
    expect(l.consume('k').allowed).toBe(false);
  });

  it('keys are independent and the key set is bounded', () => {
    const l = new TokenBucketLimiter(1, 15 * MIN, 3, () => 0);
    for (let i = 0; i < 50; i++) l.consume(`k${i}`);
    expect(l.consume('k49').allowed).toBe(false);
    expect(l.consume('fresh').allowed).toBe(true);
  });

  it('consumeAll consumes nothing when any limiter blocks', () => {
    const t = 0;
    const byIp = new TokenBucketLimiter(1, 15 * MIN, 100, () => t);
    const byAcct = new TokenBucketLimiter(10, 15 * MIN, 100, () => t);
    byIp.consume('ip');
    const r = consumeAll([
      { limiter: byIp, key: 'ip' },
      { limiter: byAcct, key: 'a' },
    ]);
    expect(r.allowed).toBe(false);
    // The victim account bucket is untouched, all 10 tokens remain.
    for (let i = 0; i < 10; i++) expect(byAcct.consume('a').allowed).toBe(true);
  });
});

describe('weighted requests (P2-S10a throttle: a flagged account pays 10 tokens, i.e. 10% of its rate)', () => {
  it('a cost-10 request takes ten tokens; the bucket then lasts a tenth as long', () => {
    const l = new TokenBucketLimiter(100, 60 * MIN, 100, () => 0);
    let allowed = 0;
    while (l.consume('k', 10).allowed) allowed++;
    expect(allowed).toBe(10);
    let normal = 0;
    const m = new TokenBucketLimiter(100, 60 * MIN, 100, () => 0);
    while (m.consume('k').allowed) normal++;
    expect(normal).toBe(100);
  });

  it('a cost above the capacity is clamped, so a tiny bucket can still be used once', () => {
    const l = new TokenBucketLimiter(5, 60 * MIN, 100, () => 0);
    expect(l.consume('k', 10).allowed).toBe(true);
    expect(l.consume('k', 10).allowed).toBe(false);
  });

  it('check() does not consume; consumeAll charges every bucket its own cost only when all allow', () => {
    const a = new TokenBucketLimiter(10, 60 * MIN, 100, () => 0);
    const b = new TokenBucketLimiter(10, 60 * MIN, 100, () => 0);
    expect(a.check('k', 10).allowed).toBe(true);
    expect(a.check('k', 10).allowed).toBe(true);
    expect(
      consumeAll([
        { limiter: a, key: 'k', cost: 10 },
        { limiter: b, key: 'k', cost: 1 },
      ]).allowed,
    ).toBe(true);
    expect(
      consumeAll([
        { limiter: a, key: 'k', cost: 1 },
        { limiter: b, key: 'k', cost: 1 },
      ]).allowed,
    ).toBe(false);
    expect(b.consume('k').allowed).toBe(true); // b was charged once by the first call only
  });
});
