import type { FeatureKey, Prisma, PrismaClient } from '@hsc/db';
import { countBookmarks } from '../personal/bookmarks';
import { dhakaDayKey, dhakaDayStart } from './dhaka-day';
import { getEffectivePlan, limitOf } from './effective';
import type { LimitCheck } from './body';

export { planLimitBody, planLimitOutcome } from './body';
export type { LimitCheck, PlanLimitOutcome } from './body';

// Server-side plan limits (PRD I.2, I.6). Every check here READS THE DATABASE (never the display cache) and is meant to
// run inside the caller's transaction, after that transaction has locked the user row (`lockUser`), so two tabs cannot
// both pass the same check. Downgrade never deletes data: limits apply to NEW actions only.

type Db = PrismaClient | Prisma.TransactionClient;

/** `SELECT … FOR UPDATE` on the user row: serialises one student's quota check and the write that follows (PRD D.10). */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
}

export async function usageOf(db: Db, userId: string, key: FeatureKey, now: Date): Promise<number> {
  switch (key) {
    case 'BOOKMARK_MAX':
      return countBookmarks(db, userId);
    case 'EXAMS_PER_DAY':
      // Custom and board-paper exams the student started today (Dhaka). Model tests have their own rules.
      return db.examAttempt.count({
        where: {
          userId,
          startedAt: { gte: dhakaDayStart(now) },
          exam: { kind: { in: ['CUSTOM', 'BOARD_PAPER'] } },
        },
      });
    case 'MISTAKE_PRACTICE_SESSIONS_PER_DAY':
    case 'PRACTICE_CHECKS_PER_DAY':
      return db.featureUsage.count({
        where: { userId, featureKey: key, periodKey: dhakaDayKey(now) },
      });
    default:
      return 0;
  }
}

/** Whether `userId` may use `key` once more under the plan in force right now. */
export async function checkFeatureLimit(
  db: Db,
  userId: string,
  key: FeatureKey,
  now: Date = new Date(),
): Promise<LimitCheck> {
  const plan = await getEffectivePlan(db, userId, now);
  const l = limitOf(plan, key);
  if (!l.enabled) return { featureKey: key, allowed: false, enabled: false, limit: null, used: 0 };
  if (l.limitValue === null)
    return { featureKey: key, allowed: true, enabled: true, limit: null, used: 0 };
  const used = await usageOf(db, userId, key, now);
  return {
    featureKey: key,
    allowed: used < l.limitValue,
    enabled: true,
    limit: l.limitValue,
    used,
  };
}

/** Run `fn` in a transaction: reuse the caller's, or open one when given the client. */
export async function inTx<T>(
  db: Db,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return '$transaction' in db ? db.$transaction((tx) => fn(tx)) : fn(db);
}

/**
 * One practice check for today (P2-S10a). Idempotent per question: checking the same question again today is the same row,
 * never a second use (re-checks are free, like the answer state the check updates). Call it inside the transaction that
 * records the answer, so a refused check records nothing and never returns the key.
 */
export async function claimPracticeCheck(
  tx: Prisma.TransactionClient,
  userId: string,
  questionId: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; check: LimitCheck }> {
  const key = 'PRACTICE_CHECKS_PER_DAY' as const;
  // An unlimited plan (Premium) has nothing to count: no lock and no usage row, so the busiest write path of a paying
  // student costs no extra rows. Only a plan with a daily number (Free) records which questions it has used today.
  const limit = limitOf(await getEffectivePlan(tx, userId, now), key);
  if (limit.enabled && limit.limitValue === null) return { ok: true };
  await lockUser(tx, userId);
  const periodKey = dhakaDayKey(now);
  const had = await tx.featureUsage.findUnique({
    where: {
      userId_featureKey_periodKey_refKey: {
        userId,
        featureKey: key,
        periodKey,
        refKey: questionId,
      },
    },
    select: { refKey: true },
  });
  if (had) return { ok: true };
  const check = await checkFeatureLimit(tx, userId, key, now);
  if (!check.allowed) return { ok: false, check };
  await tx.featureUsage.create({
    data: { userId, featureKey: key, periodKey, refKey: questionId },
  });
  return { ok: true };
}

/**
 * One mistake-practice session for today. Idempotent per seed: reloading a session already counted today (same seed)
 * is the same row, never a second use, while any new seed is a new session. Returns the refusal when the day's
 * allowance is used up.
 */
export async function claimMistakeSession(
  db: Db,
  userId: string,
  seed: string,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; check: LimitCheck }> {
  const key = 'MISTAKE_PRACTICE_SESSIONS_PER_DAY' as const;
  return inTx(db, async (tx) => {
    await lockUser(tx, userId);
    const periodKey = dhakaDayKey(now);
    const refKey = seed.slice(0, 64);
    const had = await tx.featureUsage.findUnique({
      where: { userId_featureKey_periodKey_refKey: { userId, featureKey: key, periodKey, refKey } },
      select: { refKey: true },
    });
    if (had) return { ok: true } as const;
    const check = await checkFeatureLimit(tx, userId, key, now);
    if (!check.allowed) return { ok: false, check } as const;
    await tx.featureUsage.create({ data: { userId, featureKey: key, periodKey, refKey } });
    return { ok: true } as const;
  });
}
