import { isStaff, type Prisma, type PrismaClient } from '@hsc/db';
import type { AuthUser } from '../auth/authorize';
import { dhakaDayStart } from '../plans/dhaka-day';
import { getEffectivePlan } from '../plans/effective';
import { readNumberSetting } from '../settings/read';

// Silent premium exam fair use (P2-S10a, PRD L.4). Premium has no EXAMS_PER_DAY limit, so a paid account could start
// attempts without end and pull the whole question bank through the exam screens. `premiumDailyExamFairUseCap` (ADM-25,
// default 25) bounds the attempts a paid account starts per Dhaka day. It is never advertised (/pricing says "unlimited
// practice"), and the refusal is the generic 429 RATE_LIMITED: it names no number and no plan, so it is not an OV-12 sheet.

type Db = PrismaClient | Prisma.TransactionClient;

/** The cap: the setting when valid, else the default. */
export const readPremiumExamCap = (db: Db): Promise<number> =>
  readNumberSetting(db, 'premiumDailyExamFairUseCap');

/**
 * Whether a new attempt would put a paid account over today's cap. Free accounts are bound by their plan limits instead;
 * staff are exempt (they test exams). Call it inside the transaction that holds the user lock and creates the attempt,
 * so two concurrent starts cannot both slip under the cap.
 */
export async function premiumExamCapReached(
  db: Db,
  user: Pick<AuthUser, 'id' | 'roles'>,
  now: Date,
): Promise<boolean> {
  if (isStaff(user.roles)) return false;
  const plan = await getEffectivePlan(db, user.id, now);
  if (plan.isFree) return false;
  const [cap, started] = await Promise.all([
    readPremiumExamCap(db),
    db.examAttempt.count({ where: { userId: user.id, startedAt: { gte: dhakaDayStart(now) } } }),
  ]);
  return started >= cap;
}
