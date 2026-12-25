import type { SaveEntry } from '@/dto/exam/attempt';

// The offline answer queue of the live runner (PRD G.5), as pure functions so it is unit-testable without a browser.
// One entry per item is kept (a later choice replaces the earlier one: only the last answer counts), ordered by `seq`.
// `seq` only grows for the life of the attempt, across lease epochs; the server keeps the entry with the higher seq.
// Nothing here ever holds correctness: the state holds the student's own choices as opaque option keys.

export interface QueueState {
  attemptId: string;
  /** Next seq to hand out. */
  nextSeq: number;
  /** itemId → latest choice made on this device. `null` = cleared. */
  choices: Record<string, string | null>;
  /** itemId → entry not yet acknowledged by the server. */
  pending: Record<string, SaveEntry>;
  /** Items the student flagged "পরে দেখব" (device-local, never sent). */
  marked: string[];
  /** serverNow − Date.now() at the last response, ms. */
  offsetMs: number;
  /** Generated once per attempt (G.11). */
  idempotencyKey: string;
  /** The student pressed submit (or the timer ended) and the server has not confirmed yet. */
  submitReason: 'USER' | 'TIMER' | null;
}

export function emptyQueue(attemptId: string, idempotencyKey: string): QueueState {
  return {
    attemptId,
    nextSeq: 1,
    choices: {},
    pending: {},
    marked: [],
    offsetMs: 0,
    idempotencyKey,
    submitReason: null,
  };
}

/** Record a choice; returns a new state. `nowMs` is the device clock, corrected by the stored offset. */
export function choose(
  s: QueueState,
  itemId: string,
  optionKey: string | null,
  nowMs: number,
): QueueState {
  const seq = s.nextSeq;
  return {
    ...s,
    nextSeq: seq + 1,
    choices: { ...s.choices, [itemId]: optionKey },
    pending: {
      ...s.pending,
      [itemId]: {
        itemId,
        optionKey,
        seq,
        adjustedAnsweredAt: Math.max(0, Math.round(nowMs + s.offsetMs)),
      },
    },
  };
}

/** Pending entries in seq order, at most `max`. */
export function nextBatch(s: QueueState, max: number): SaveEntry[] {
  return Object.values(s.pending)
    .sort((a, b) => a.seq - b.seq)
    .slice(0, max);
}

export function pendingCount(s: QueueState): number {
  return Object.keys(s.pending).length;
}

/** Drop what the server confirmed: everything sent in the batch, plus anything at or below `ackSeq`. */
export function acknowledge(s: QueueState, sent: readonly SaveEntry[], ackSeq: number): QueueState {
  const pending = { ...s.pending };
  for (const e of sent) {
    const cur = pending[e.itemId];
    // a newer choice for the same item made while the request was in flight stays queued
    if (cur && cur.seq === e.seq) delete pending[e.itemId];
  }
  for (const [id, e] of Object.entries(pending)) if (e.seq <= ackSeq) delete pending[id];
  return { ...s, pending };
}

export function toggleMark(s: QueueState, itemId: string): QueueState {
  return {
    ...s,
    marked: s.marked.includes(itemId)
      ? s.marked.filter((x) => x !== itemId)
      : [...s.marked, itemId],
  };
}

export function setOffset(s: QueueState, serverNowMs: number, deviceNowMs: number): QueueState {
  return { ...s, offsetMs: Math.round(serverNowMs - deviceNowMs) };
}

/** Seconds left to the server deadline, using the saved offset; never below 0. */
export function secondsLeft(deadlineAtMs: number, deviceNowMs: number, offsetMs: number): number {
  return Math.max(0, Math.ceil((deadlineAtMs - (deviceNowMs + offsetMs)) / 1000));
}

/** mm:ss, or h:mm:ss from an hour up; Latin digits (rendered with the .num class). */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Merge the server's saved choices into a fresh load: the device's own queued choices win for items still pending
 * (they are newer), everything else shows what the server holds.
 */
export function mergeServer(
  s: QueueState,
  saved: ReadonlyArray<{ itemId: string; optionKey: string | null }>,
): QueueState {
  const choices: Record<string, string | null> = {};
  for (const x of saved) choices[x.itemId] = x.optionKey;
  for (const [id, e] of Object.entries(s.pending)) choices[id] = e.optionKey;
  return { ...s, choices };
}
