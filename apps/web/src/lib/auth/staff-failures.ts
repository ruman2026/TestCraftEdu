import { LruTtlCache } from '../lru';

/** PRD L.12: more than 5 failed staff logins in 15 minutes raises an alert. */
export const STAFF_FAILURE_WINDOW_MS = 15 * 60_000;
export const STAFF_FAILURE_ALERT_AFTER = 5;

/**
 * In-process sliding window of failed staff sign-ins. P1-S2 only counts and logs
 * (`auth.staff_login_failed`, and `auth.staff_login_alert` past the threshold); the alert channel
 * is P2-S10. Nothing is written to AuditLog, so an attacker cannot grow it (approved decision).
 */
export class StaffLoginFailureCounter {
  private readonly byUser: LruTtlCache<number[]>;
  constructor(
    private readonly now: () => number = Date.now,
    maxUsers = 1_000,
  ) {
    this.byUser = new LruTtlCache<number[]>(maxUsers, STAFF_FAILURE_WINDOW_MS, now);
  }

  /** Records one failure and returns how many fall inside the window. */
  record(userId: string): { count: number; alert: boolean } {
    const t = this.now();
    const recent = (this.byUser.get(userId) ?? []).filter((x) => t - x < STAFF_FAILURE_WINDOW_MS);
    recent.push(t);
    this.byUser.set(userId, recent);
    return { count: recent.length, alert: recent.length > STAFF_FAILURE_ALERT_AFTER };
  }
}
