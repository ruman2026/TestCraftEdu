// Daily limits reset at midnight Dhaka time (UTC+6, no daylight saving; the same zone the exam windows use).
const OFFSET_MS = 6 * 3_600_000;
const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` of the Dhaka calendar day containing `now`: the `periodKey` of a DAY limit. */
export function dhakaDayKey(now: Date): string {
  return new Date(now.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** The instant the current Dhaka day began. */
export function dhakaDayStart(now: Date): Date {
  const local = now.getTime() + OFFSET_MS;
  return new Date(local - (((local % DAY_MS) + DAY_MS) % DAY_MS) - OFFSET_MS);
}
