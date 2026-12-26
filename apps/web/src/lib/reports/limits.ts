import { consumeAll, TokenBucketLimiter, type LimitResult } from '../rate-limit';

// PRD L.4 "Report": signed-in 20 per hour, guests 3 per hour per device. A guest is limited per signed device cookie (3/h)
// AND per IP range. P2-S10a raised the IP-range ceiling from 3 to 30 per hour: the range bucket only has to stop a guest who
// clears cookies, and at 3 a mobile carrier's CGNAT (thousands of students behind one range) locked every guest out of
// reporting. Signing in still lifts both.

export const REPORTS_PER_HOUR_SIGNED_IN = 20;
export const REPORTS_PER_HOUR_GUEST = 3;
export const REPORTS_PER_HOUR_GUEST_IP_RANGE = 30;
const HOUR_MS = 60 * 60 * 1000;

export interface ReportLimits {
  /** Signed-in student. */
  user(userId: string): LimitResult;
  /** Guest: the hashed device and the HMAC of the IP range. */
  guest(deviceKey: string, ipKey: string): LimitResult;
}

export function createReportLimits(now: () => number = Date.now): ReportLimits {
  const users = new TokenBucketLimiter(REPORTS_PER_HOUR_SIGNED_IN, HOUR_MS, 5_000, now);
  const devices = new TokenBucketLimiter(REPORTS_PER_HOUR_GUEST, HOUR_MS, 10_000, now);
  const ranges = new TokenBucketLimiter(REPORTS_PER_HOUR_GUEST_IP_RANGE, HOUR_MS, 10_000, now);
  return {
    user: (userId) => users.consume(userId),
    guest: (deviceKey, ipKey) =>
      consumeAll([
        { limiter: devices, key: deviceKey },
        { limiter: ranges, key: ipKey },
      ]),
  };
}

/** One bucket set per process (single app instance, PRD L.4). */
export const reportLimits: ReportLimits = createReportLimits();
