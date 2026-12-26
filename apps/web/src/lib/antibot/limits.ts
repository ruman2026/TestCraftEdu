import { TokenBucketLimiter, consumeAll, type LimitResult } from '../rate-limit';
import { throttleCostFor } from './scraper';

// PRD L.4 "Question/list/board pages (API)": 600 an hour per signed-in account, 300 an hour per guest device and 3,000 an
// hour per IP range (a weak signal: carriers share addresses). One set of buckets for every list-like route (chapter and
// board "load more", practice sessions), so asking three different routes does not triple the allowance. Single app
// instance, bounded LRUs (CLAUDE.md). A throttled account (fair-use.ts) pays ten tokens a request: 10% of its rate.

const HOUR = 60 * 60 * 1000;
export const LIST_USER_PER_HOUR = 600;
export const LIST_DEVICE_PER_HOUR = 300;
export const LIST_IP_RANGE_PER_HOUR = 3_000;

const users = new TokenBucketLimiter(LIST_USER_PER_HOUR, HOUR, 5_000);
const devices = new TokenBucketLimiter(LIST_DEVICE_PER_HOUR, HOUR, 10_000);
const ranges = new TokenBucketLimiter(LIST_IP_RANGE_PER_HOUR, HOUR, 5_000);

export interface ListCaller {
  userId: string | null;
  /** A guest's verified device id; null when there is no valid cookie (that guest is bounded by the IP range only). */
  deviceId: string | null;
  /** HMAC of the IP range (never the address). */
  ipScopeKey: string;
}

/** Account first, then device, then IP range (PRD L.4). */
export function consumeListLimit(c: ListCaller): LimitResult {
  if (c.userId) return users.consume(c.userId, throttleCostFor(c.userId));
  return consumeAll([
    { limiter: ranges, key: c.ipScopeKey },
    ...(c.deviceId ? [{ limiter: devices, key: c.deviceId }] : []),
  ]);
}
