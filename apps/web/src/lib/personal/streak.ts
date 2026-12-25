// Streak and daily-goal rules (PRD C.10). Pure: the day keys are Asia/Dhaka calendar days ('YYYY-MM-DD'), so the
// midnight boundary is decided once, in `dhakaKey`, and everything else is date arithmetic on those keys.

const DAY_MS = 24 * 60 * 60 * 1000;
/** Bound on the walk (and on the rows the caller loads): a streak longer than this shows as this many days. */
export const STREAK_WINDOW_DAYS = 400;
/** "A streak survives one missed day per 14 days": a missed day is forgiven only if no other one was in the 14 before. */
export const FREEZE_SPACING_DAYS = 14;

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** The Asia/Dhaka calendar day (UTC+6, no DST) of an instant, e.g. 23:50 and 00:10 Dhaka are two different keys. */
export function dhakaKey(now: Date): string {
  return new Date(now.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

const toMs = (key: string) => Date.parse(`${key}T00:00:00Z`);
export const addDays = (key: string, n: number): string =>
  new Date(toMs(key) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (later: string, earlier: string) =>
  Math.round((toMs(later) - toMs(earlier)) / DAY_MS);

export interface Streak {
  /** Days with the goal met, counting back from today (today only once it is met). */
  days: number;
  /** The most recent day the automatic freeze forgave, or null. */
  freezeUsedOn: string | null;
  /** True when a missed day would be forgiven today (no freeze within the last 14 days). */
  freezeAvailable: boolean;
}

/**
 * Walk back from today. Today is "still to play": not met yet is not a miss. A missed day inside the streak is bridged
 * by the freeze only if the next more recent bridged day is at least 14 days later, and only when a met day lies
 * beyond it, so two misses in a row (or two within 14 days) end the streak.
 */
export function computeStreak(met: ReadonlySet<string>, today: string): Streak {
  let days = 0;
  let freezeUsedOn: string | null = null;
  let cursor = addDays(today, -1);
  if (met.has(today)) days = 1;
  for (let i = 0; i < STREAK_WINDOW_DAYS; i++, cursor = addDays(cursor, -1)) {
    if (met.has(cursor)) {
      days++;
      continue;
    }
    const canFreeze =
      freezeUsedOn === null || daysBetween(freezeUsedOn, cursor) >= FREEZE_SPACING_DAYS;
    // The day before a missed day must be met, or the freeze would only bridge to nothing.
    if (canFreeze && met.has(addDays(cursor, -1))) {
      freezeUsedOn = cursor;
      continue;
    }
    break;
  }
  const freezeAvailable =
    freezeUsedOn === null || daysBetween(today, freezeUsedOn) >= FREEZE_SPACING_DAYS;
  return { days, freezeUsedOn, freezeAvailable };
}
