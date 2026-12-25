// Exam ordering and option keys (PRD G.2, G.4, D.3.8). Pure: no database, no clock.
//
// Shuffles use a seeded PRNG (seed = attempt id), so an attempt's order is reproducible and tests are stable.
// Passage (StimulusGroup) members are one block: the question shuffle permutes whole blocks and single questions, and a
// block's members keep `stimulusOrder`. Option shuffling is per question and independent of blocks.

/** xmur3 string hash -> 32-bit seed. */
function hashSeed(s: string): () => number {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

/** mulberry32: a small seeded PRNG returning floats in [0, 1). */
export function seededRandom(seed: string): () => number {
  let a = hashSeed(seed)();
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates on a copy. */
export function seededShuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

export interface OrderInput {
  questionId: string;
  /** Position in the exam (printed order for board papers). */
  position: number;
  stimulusGroupId: string | null;
  stimulusOrder: number | null;
}

/**
 * The attempt's question order. Without shuffling: exam position order, but a passage block is still kept contiguous
 * in `stimulusOrder` at the place of its first member. With shuffling: blocks and singles are permuted as units.
 */
export function orderQuestions(
  items: readonly OrderInput[],
  shuffle: boolean,
  attemptId: string,
): string[] {
  const sorted = [...items].sort((a, b) => a.position - b.position);
  const units: OrderInput[][] = [];
  const unitOfGroup = new Map<string, OrderInput[]>();
  for (const it of sorted) {
    if (it.stimulusGroupId === null) {
      units.push([it]);
      continue;
    }
    let unit = unitOfGroup.get(it.stimulusGroupId);
    if (!unit) {
      unit = [];
      unitOfGroup.set(it.stimulusGroupId, unit);
      units.push(unit);
    }
    unit.push(it);
  }
  for (const u of units)
    u.sort(
      (a, b) =>
        (a.stimulusOrder ?? 0) - (b.stimulusOrder ?? 0) ||
        (a.questionId < b.questionId ? -1 : a.questionId > b.questionId ? 1 : 0),
    );
  const arranged = shuffle ? seededShuffle(units, seededRandom(`${attemptId}:q`)) : units;
  return arranged.flatMap((u) => u.map((m) => m.questionId));
}

/** Option ids in display order for one question (PRD D.6 `optionOrder`). `optionIdsByPosition` is the printed order. */
export function orderOptions(
  optionIdsByPosition: readonly string[],
  shuffle: boolean,
  attemptId: string,
  questionId: string,
): string[] {
  return shuffle
    ? seededShuffle(optionIdsByPosition, seededRandom(`${attemptId}:o:${questionId}`))
    : [...optionIdsByPosition];
}

/** The opaque per-attempt key of the option at a display index: k1..k6 (PRD G.2). */
export const optionKey = (index: number): string => `k${index + 1}`;

export const OPTION_KEY = /^k[1-6]$/;

/** Resolve a client key to a database option id through the item's `optionOrder`; null when it does not exist. */
export function resolveOptionKey(optionOrder: readonly string[], key: string): string | null {
  if (!OPTION_KEY.test(key)) return null;
  return optionOrder[Number(key.slice(1)) - 1] ?? null;
}

/** The key the student saw for a saved option id, or null (cleared, or not in the order). */
export function keyOfOption(
  optionOrder: readonly string[],
  optionId: string | null,
): string | null {
  if (optionId === null) return null;
  const i = optionOrder.indexOf(optionId);
  return i < 0 ? null : optionKey(i);
}

/** PRD G.4: `deadlineAt = min(startedAt + durationSeconds, exam.windowEndAt)`. */
export function computeDeadline(
  startedAt: Date,
  durationSeconds: number,
  windowEndAt: Date | null,
): Date {
  const byDuration = new Date(startedAt.getTime() + durationSeconds * 1000);
  return windowEndAt !== null && windowEndAt < byDuration ? windowEndAt : byDuration;
}
