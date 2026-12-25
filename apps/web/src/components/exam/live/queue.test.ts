import { describe, expect, it } from 'vitest';
import {
  acknowledge,
  choose,
  emptyQueue,
  formatClock,
  mergeServer,
  nextBatch,
  pendingCount,
  secondsLeft,
  setOffset,
  toggleMark,
} from './queue';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const q0 = () =>
  emptyQueue('00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-0000000000bb');

describe('exam answer queue', () => {
  it('keeps only the latest choice per item, with rising seq', () => {
    let s = choose(q0(), A, 'k1', 1000);
    s = choose(s, B, 'k2', 2000);
    s = choose(s, A, 'k3', 3000);
    expect(pendingCount(s)).toBe(2);
    expect(nextBatch(s, 10).map((e) => [e.itemId, e.optionKey, e.seq])).toEqual([
      [B, 'k2', 2],
      [A, 'k3', 3],
    ]);
    expect(s.choices[A]).toBe('k3');
  });

  it('a cleared answer is queued as null', () => {
    const s = choose(choose(q0(), A, 'k1', 1), A, null, 2);
    expect(nextBatch(s, 5)[0]?.optionKey).toBeNull();
  });

  it('stamps adjustedAnsweredAt with the server offset', () => {
    const s = choose(setOffset(q0(), 10_500, 10_000), A, 'k1', 20_000);
    expect(nextBatch(s, 1)[0]?.adjustedAnsweredAt).toBe(20_500);
  });

  it('acknowledge removes sent entries but keeps a newer choice made in flight', () => {
    let s = choose(q0(), A, 'k1', 1);
    const sent = nextBatch(s, 10);
    s = choose(s, A, 'k2', 2); // changed while the request was out
    s = acknowledge(s, sent, 1);
    expect(nextBatch(s, 10)).toHaveLength(1);
    expect(nextBatch(s, 10)[0]?.optionKey).toBe('k2');
  });

  it('acknowledge by ackSeq drops everything at or below it', () => {
    let s = choose(choose(q0(), A, 'k1', 1), B, 'k2', 2);
    s = acknowledge(s, [], 2);
    expect(pendingCount(s)).toBe(0);
  });

  it('batches are capped', () => {
    let s = q0();
    for (let i = 0; i < 5; i++) s = choose(s, `00000000-0000-4000-8000-00000000010${i}`, 'k1', i);
    expect(nextBatch(s, 3)).toHaveLength(3);
  });

  it('toggles the review mark', () => {
    let s = toggleMark(q0(), A);
    expect(s.marked).toEqual([A]);
    s = toggleMark(s, A);
    expect(s.marked).toEqual([]);
  });

  it('mergeServer keeps pending device choices over the server copy', () => {
    const s = mergeServer(choose(q0(), A, 'k3', 1), [
      { itemId: A, optionKey: 'k1' },
      { itemId: B, optionKey: 'k2' },
    ]);
    expect(s.choices).toEqual({ [A]: 'k3', [B]: 'k2' });
  });

  it('computes time left from the server deadline and never goes negative', () => {
    expect(secondsLeft(100_000, 40_000, 0)).toBe(60);
    expect(secondsLeft(100_000, 40_000, 5_000)).toBe(55);
    expect(secondsLeft(100_000, 200_000, 0)).toBe(0);
  });

  it('formats the clock in Latin digits', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(24 * 60 + 13)).toBe('24:13');
    expect(formatClock(3600 + 61)).toBe('1:01:01');
  });
});
