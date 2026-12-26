import { LruTtlCache } from './lru';

interface Bucket {
  tokens: number;
  updatedAt: number;
}

export interface LimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * In-process token bucket (PRD L.4, single app instance). `capacity` tokens refill evenly over
 * `windowMs`. Memory is bounded: an LRU of `maxKeys` buckets; a bucket is full again after one
 * window, so dropping it after that time loses nothing.
 */
export class TokenBucketLimiter {
  private readonly buckets: LruTtlCache<Bucket>;
  constructor(
    private readonly capacity: number,
    private readonly windowMs: number,
    maxKeys = 10_000,
    private readonly now: () => number = Date.now,
  ) {
    this.buckets = new LruTtlCache<Bucket>(maxKeys, windowMs, now);
  }

  private level(key: string): Bucket {
    const t = this.now();
    const b = this.buckets.get(key) ?? { tokens: this.capacity, updatedAt: t };
    const refilled = Math.min(
      this.capacity,
      b.tokens + ((t - b.updatedAt) * this.capacity) / this.windowMs,
    );
    return { tokens: refilled, updatedAt: t };
  }

  /**
   * Would a request be allowed now? Does not consume. `cost` is how many tokens the request takes: 1 normally, 10 for an
   * account throttled to 10% of its rate (PRD L.4 scraping signals). Clamped to the capacity so it can always be met.
   */
  check(key: string, cost = 1): LimitResult {
    const need = Math.min(Math.max(1, cost), this.capacity);
    const b = this.level(key);
    if (b.tokens >= need) return { allowed: true, retryAfterSeconds: 0 };
    const missingMs = ((need - b.tokens) * this.windowMs) / this.capacity;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(missingMs / 1000)) };
  }

  consume(key: string, cost = 1): LimitResult {
    const need = Math.min(Math.max(1, cost), this.capacity);
    const r = this.check(key, need);
    if (r.allowed) {
      const b = this.level(key);
      this.buckets.set(key, { tokens: b.tokens - need, updatedAt: b.updatedAt });
    }
    return r;
  }
}

/**
 * Consume from several limiters atomically: nothing is consumed unless every one allows, so an
 * attacker cannot burn a victim's account bucket while already blocked by IP range.
 */
export function consumeAll(
  entries: { limiter: TokenBucketLimiter; key: string; cost?: number }[],
): LimitResult {
  let worst: LimitResult = { allowed: true, retryAfterSeconds: 0 };
  for (const e of entries) {
    const r = e.limiter.check(e.key, e.cost);
    if (!r.allowed && r.retryAfterSeconds >= worst.retryAfterSeconds) worst = r;
  }
  if (!worst.allowed) return worst;
  for (const e of entries) e.limiter.consume(e.key, e.cost);
  return worst;
}
