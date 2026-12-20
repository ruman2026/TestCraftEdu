import { describe, expect, it } from 'vitest';
import { LruTtlCache } from './lru';

describe('LruTtlCache', () => {
  it('expires entries after the TTL', () => {
    let t = 0;
    const c = new LruTtlCache<number>(10, 60_000, () => t);
    c.set('a', 1);
    t = 59_999;
    expect(c.get('a')).toBe(1);
    t = 60_000;
    expect(c.get('a')).toBeUndefined();
  });

  it('never exceeds maxEntries and evicts the least recently used', () => {
    const c = new LruTtlCache<number>(3, 60_000, () => 0);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    c.get('a'); // a is now most recent
    c.set('d', 4);
    expect(c.size).toBe(3);
    expect(c.get('b')).toBeUndefined();
    expect(c.get('a')).toBe(1);
  });

  it('delete removes an entry', () => {
    const c = new LruTtlCache<number>(3, 1000, () => 0);
    c.set('a', 1);
    c.delete('a');
    expect(c.get('a')).toBeUndefined();
  });
});
