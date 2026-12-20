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
