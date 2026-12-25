import { describe, expect, it } from 'vitest';
import {
  computeDeadline,
  keyOfOption,
  optionKey,
  orderOptions,
  orderQuestions,
  resolveOptionKey,
  seededRandom,
  seededShuffle,
} from './order';
import { selectForExam, type Candidate } from './select';

const q = (
  id: string,
  position: number,
  group: string | null = null,
  so: number | null = null,
) => ({ questionId: id, position, stimulusGroupId: group, stimulusOrder: so });

describe('seeded shuffle (PRD G.2)', () => {
  it('is reproducible per seed and differs between seeds', () => {
    const a = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], seededRandom('attempt-1'));
    const b = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], seededRandom('attempt-1'));
    const c = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], seededRandom('attempt-2'));
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(a).not.toEqual(c);
  });
});

describe('orderQuestions: stimulus blocks stay whole (PRD G.2, D.3.8)', () => {
  const items = [
    q('a', 1),
    q('p3', 2, 'G', 3),
    q('p1', 3, 'G', 1),
    q('b', 4),
    q('p2', 5, 'G', 2),
    q('c', 6),
    q('d', 7),
  ];
  it('without shuffling, the block is contiguous in stimulusOrder at its first member', () => {
    expect(orderQuestions(items, false, 'x')).toEqual(['a', 'p1', 'p2', 'p3', 'b', 'c', 'd']);
  });
  it('with shuffling, every seed keeps the block contiguous and in stimulusOrder', () => {
    for (let i = 0; i < 60; i++) {
      const out = orderQuestions(items, true, `attempt-${i}`);
      expect([...out].sort()).toEqual(['a', 'b', 'c', 'd', 'p1', 'p2', 'p3']);
      const at = out.indexOf('p1');
      expect(out.slice(at, at + 3)).toEqual(['p1', 'p2', 'p3']);
    }
  });
  it('is the same for the same attempt id', () => {
    expect(orderQuestions(items, true, 'same')).toEqual(orderQuestions(items, true, 'same'));
  });
});

describe('option keys (PRD G.2): the client only ever sees k1..kN', () => {
  const ids = ['o-a', 'o-b', 'o-c', 'o-d'];
  it('shuffles per question and per attempt, and keeps every option', () => {
    const o1 = orderOptions(ids, true, 'att', 'q1');
    expect([...o1].sort()).toEqual(ids);
    expect(orderOptions(ids, true, 'att', 'q1')).toEqual(o1);
    expect(orderOptions(ids, false, 'att', 'q1')).toEqual(ids);
  });
  it('resolves keys through optionOrder and rejects anything else', () => {
    const order = ['o-c', 'o-a', 'o-d', 'o-b'];
    expect(resolveOptionKey(order, 'k1')).toBe('o-c');
    expect(resolveOptionKey(order, 'k4')).toBe('o-b');
    expect(resolveOptionKey(order, 'k5')).toBeNull(); // only four options
    expect(resolveOptionKey(order, 'k0')).toBeNull();
    expect(resolveOptionKey(order, 'o-c')).toBeNull(); // a database id is never a key
    expect(optionKey(2)).toBe('k3');
    expect(keyOfOption(order, 'o-d')).toBe('k3');
    expect(keyOfOption(order, null)).toBeNull();
    expect(keyOfOption(order, 'nope')).toBeNull();
  });
});

describe('computeDeadline (PRD G.4)', () => {
  const start = new Date('2027-01-01T10:00:00Z');
  it('is start + duration without a window', () => {
    expect(computeDeadline(start, 1500, null).toISOString()).toBe('2027-01-01T10:25:00.000Z');
  });
  it('is capped by windowEndAt', () => {
    const end = new Date('2027-01-01T10:10:00Z');
    expect(computeDeadline(start, 1500, end)).toEqual(end);
    expect(computeDeadline(start, 60, end).toISOString()).toBe('2027-01-01T10:01:00.000Z');
  });
});

const cand = (
  id: string,
  unit = id,
  so: number | null = null,
  familyId: string | null = null,
  exactRepeat = false,
): Candidate => ({ id, unitKey: unit, stimulusOrder: so, familyId, exactRepeat });

describe('selectForExam (PRD G.10)', () => {
  it('takes singles up to the count', () => {
    const r = selectForExam([cand('a'), cand('b'), cand('c'), cand('d')], 3);
    expect(r.ids).toEqual(['a', 'b', 'c']);
    expect(r.overshot).toBe(false);
  });
  it('takes a block whole, in stimulusOrder, or not at all', () => {
    const pool = [
      cand('s1'),
      cand('p2', 'G', 2),
      cand('p1', 'G', 1),
      cand('p3', 'G', 3),
      cand('s2'),
    ];
    // 4 wanted: s1, the block fits (4 total) in stimulusOrder, s2 would be the fifth and is left out
    expect(selectForExam(pool, 4).ids).toEqual(['s1', 'p1', 'p2', 'p3']);
    // 2 wanted: the block does not fit and never splits; s1 and s2 fill the count
    expect(selectForExam(pool, 2).ids).toEqual(['s1', 's2']);
  });
  it('may overshoot by at most two to keep a block intact, then says so', () => {
    const pool = [
      cand('s1'),
      cand('s2'),
      cand('p1', 'G', 1),
      cand('p2', 'G', 2),
      cand('p3', 'G', 3),
    ];
    const r = selectForExam(pool, 3);
    expect(r.ids).toEqual(['s1', 's2', 'p1', 'p2', 'p3']);
    expect(r.overshot).toBe(true);
    // a block of 4 would overshoot 3 by more than 2: not taken
    const big = [
      cand('s1'),
      cand('s2'),
      cand('b1', 'B', 1),
      cand('b2', 'B', 2),
      cand('b3', 'B', 3),
      cand('b4', 'B', 4),
    ];
    const r2 = selectForExam(big, 3);
    expect(r2.ids).toEqual(['s1', 's2']);
    expect(r2.ids).not.toContain('b1');
  });
  it('never splits a block, whatever the count', () => {
    const pool = [
      cand('p1', 'G', 1),
      cand('p2', 'G', 2),
      cand('p3', 'G', 3),
      cand('s1'),
      cand('s2'),
      cand('s3'),
    ];
    for (let n = 1; n <= 6; n++) {
      const ids = selectForExam(pool, n).ids;
      const inBlock = ids.filter((i) => i.startsWith('p'));
      expect([0, 3]).toContain(inBlock.length);
    }
  });
  it('excludes EXACT_REPEAT family members and avoids a second member of a family', () => {
    const pool = [
      cand('a', 'a', null, 'F1'),
      cand('a-repeat', 'a-repeat', null, 'F1', true),
      cand('a-reworded', 'a-reworded', null, 'F1'),
      cand('b'),
    ];
    expect(selectForExam(pool, 3).ids).toEqual(['a', 'b', 'a-reworded']); // reworded only when the pool is short
    expect(selectForExam(pool, 3).ids).not.toContain('a-repeat');
    expect(selectForExam(pool, 2).ids).toEqual(['a', 'b']);
  });
});
