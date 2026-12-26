import { LruTtlCache } from '../lru';

// PREMISE: Question.publicCode is random (generatePublicCode, crypto.randomInt), never sequential or time-ordered, so listing
// order and import order do not correlate with code order. antibot.test.ts pins this with the real generator. If the code
// format ever changes, revisit the walk detector first.
//
// Scraping signals (PRD L.4): a very high number of distinct questions viewed by one account in a day, and a walk through
// the question-code space. Both are in-process (single app instance) and bounded. They only DECIDE; flagging and
// throttling are in `fair-use.ts`. No automatic ban.

// ───────── sequential publicCode walk ─────────

// `Q` + 6 Crockford Base32 characters (packages/db reference-code.ts). Codes are random, so two codes that are a few
// steps apart numerically do not come from browsing: no chapter, paper or search lists questions in code order.
// A client that asks for code after code at a distance of at most WALK_MAX_STEP, WALK_RUN times in a row, is
// enumerating the code space (or replaying a sorted dump of it). The chance that a person produces ONE such step is
// about 1 in 8 million; a run of eight is not an accident.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const WALK_MAX_STEP = 64;
export const WALK_RUN = 8;

/** The position of a public code in the code space, or null when it is not a well-formed code. */
export function codeValue(publicCode: string): number | null {
  if (!/^Q[0-9A-HJKMNP-TV-Z]{6}$/.test(publicCode)) return null;
  let v = 0;
  for (const ch of publicCode.slice(1)) v = v * 32 + ALPHABET.indexOf(ch);
  return v;
}

interface Walk {
  last: number;
  run: number;
}

export class WalkDetector {
  private readonly state: LruTtlCache<Walk>;
  constructor(maxKeys = 5_000, ttlMs = 60 * 60 * 1000, now: () => number = Date.now) {
    this.state = new LruTtlCache<Walk>(maxKeys, ttlMs, now);
  }

  /** Feed the next code `identity` asked for. True when that makes a walk (the run starts over afterwards). */
  observe(identity: string, publicCode: string): boolean {
    const v = codeValue(publicCode);
    if (v === null) return false;
    const w = this.state.get(identity);
    if (!w) {
      this.state.set(identity, { last: v, run: 0 });
      return false;
    }
    const d = Math.abs(v - w.last);
    if (d === 0) return false; // the same question again (a re-check) is not a step
    const run = d <= WALK_MAX_STEP ? w.run + 1 : 0;
    const walking = run >= WALK_RUN;
    this.state.set(identity, { last: v, run: walking ? 0 : run });
    return walking;
  }
}

// ───────── distinct questions per account per day ─────────

interface Day {
  day: string;
  codes: Set<string>;
}

/**
 * Distinct question codes one account has viewed today (Asia/Dhaka day). Memory is bounded twice: an LRU of accounts, and
 * each account's set stops growing one past the cap (counting beyond that adds nothing: the account is already flagged).
 */
export class DistinctQuestionTracker {
  private readonly days: LruTtlCache<Day>;
  constructor(maxUsers = 2_000, ttlMs = 26 * 60 * 60 * 1000, now: () => number = Date.now) {
    this.days = new LruTtlCache<Day>(maxUsers, ttlMs, now);
  }

  /** Record `codes` for `userId` and return today's distinct count (at most `cap + 1`). */
  add(userId: string, dayKey: string, codes: readonly string[], cap: number): number {
    let d = this.days.get(userId);
    if (!d || d.day !== dayKey) d = { day: dayKey, codes: new Set() };
    for (const c of codes) {
      if (d.codes.size > cap) break;
      d.codes.add(c);
    }
    this.days.set(userId, d);
    return d.codes.size;
  }
}

// ───────── throttle state ─────────

/** A throttled account gets 10% of its rate: every request costs ten tokens instead of one (PRD L.4). */
export const THROTTLE_COST = 10;

const throttled = new LruTtlCache<true>(2_000, 24 * 60 * 60 * 1000);
export const throttleCostFor = (userId: string): number =>
  throttled.get(userId) ? THROTTLE_COST : 1;
export const markThrottled = (userId: string): void => throttled.set(userId, true);
export const isThrottled = (userId: string): boolean => throttled.get(userId) === true;
export const clearThrottle = (userId: string): void => throttled.delete(userId);
