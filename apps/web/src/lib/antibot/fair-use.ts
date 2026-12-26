import { isStaff, writeAudit, type PrismaClient } from '@hsc/db';
import type { AuthUser } from '../auth/authorize';
import { getLogger } from '../logger';
import { LruTtlCache } from '../lru';
import { dhakaDayKey } from '../plans/dhaka-day';
import { readNumberSetting } from '../settings/read';
import { DistinctQuestionTracker, WalkDetector, markThrottled } from './scraper';

// Silent fair use (P2-S10a, PRD L.4 "Scraping signals"). An account that views a very high number of distinct questions in
// a day, or walks the question-code space, is flagged for review (one `SCRAPER_FLAGGED` AuditLog row per account per day)
// and throttled to 10% of its rate. Nothing is shown to the student and nothing is banned: the response is the normal
// one, only slower to repeat. The caps are admin settings (ADM-25) and are never advertised on /pricing.

export type ScraperReason = 'DAILY_DISTINCT_CAP' | 'SEQUENTIAL_WALK';

const walk = new WalkDetector();
const distinct = new DistinctQuestionTracker();
/** One flag per account per Dhaka day. Bounded; a restart can flag an account a second time, never twice at once. */
const flaggedToday = new LruTtlCache<true>(5_000, 26 * 60 * 60 * 1000);

const CAP_TTL_MS = 30_000;
let capCache: { value: number; at: number } | null = null;

/** The distinct-question cap: the setting when valid, else the default. Cached 30 s (read on every list call). */
async function readCap(prisma: PrismaClient, now: number): Promise<number> {
  if (capCache && now - capCache.at < CAP_TTL_MS) return capCache.value;
  const value = await readNumberSetting(prisma, 'dailyDistinctQuestionCap');
  capCache = { value, at: now };
  return value;
}

/** Test seam: forget the cached cap. */
export function resetFairUseState(): void {
  capCache = null;
}

async function flag(
  prisma: PrismaClient,
  userId: string,
  reason: ScraperReason,
  detail: { distinct?: number; cap?: number },
  now: Date,
): Promise<void> {
  markThrottled(userId); // immediately, even if the audit row below fails
  const once = `${userId}:${dhakaDayKey(now)}`;
  if (flaggedToday.get(once)) return;
  flaggedToday.set(once, true);
  try {
    await writeAudit(prisma, {
      actorId: null,
      actorRole: null,
      action: 'SCRAPER_FLAGGED',
      entityType: 'User',
      entityId: userId,
      after: { reason, ...detail },
    });
    getLogger().warn('scraper flagged', { userId, reason });
  } catch (err) {
    getLogger().error('scraper flag audit failed', { userId, err: String(err) });
  }
}

/**
 * Note the questions an account has just been shown or asked for. Never throws and never changes the response: it only
 * flags and throttles. Staff are exempt (they work through the admin screens, which are not counted).
 */
export async function noteQuestionViews(
  prisma: PrismaClient,
  user: AuthUser | null,
  codes: readonly string[],
  now: Date = new Date(),
): Promise<void> {
  if (!user || codes.length === 0 || isStaff(user.roles)) return;
  try {
    let walked = false;
    for (const c of codes) if (walk.observe(user.id, c)) walked = true;
    const cap = await readCap(prisma, now.getTime());
    const count = distinct.add(user.id, dhakaDayKey(now), codes, cap);
    if (walked) await flag(prisma, user.id, 'SEQUENTIAL_WALK', {}, now);
    if (count > cap)
      await flag(prisma, user.id, 'DAILY_DISTINCT_CAP', { distinct: count, cap }, now);
  } catch (err) {
    getLogger().error('fair-use check failed', { userId: user.id, err: String(err) });
  }
}
