import type { Prisma, PrismaClient } from '@hsc/db';
import type { z } from 'zod';
import { numberSetting, settingDefault } from '../settings/registry';

// Practice settings (PRD C.4, C.7, K.3, L.4), typed in code with defaults; an AppSetting row overrides a value. A
// missing or invalid value uses the PRD default, as the guest reveal limits do.

type Db = PrismaClient | Prisma.TransactionClient;

export interface PracticeSettings {
  /** C.4: a session holds up to 20 questions ("setting"). */
  sessionSize: number;
  /** K.3: guests get one session of up to 10 questions per day = 10 practice checks per device per day. */
  guestQuestionsPerDay: number;
  /** L.4: the IP-range ceiling shared with reveals (same setting as the reveal ceiling). */
  guestPerIpRangePerDay: number;
  /** C.7: a mistake is mastered after this many correct answers in a row (`mistakeMasteryStreak`). */
  masteryStreak: number;
}

export const PRACTICE_DEFAULTS: PracticeSettings = {
  sessionSize: settingDefault('practiceSessionSize'),
  guestQuestionsPerDay: settingDefault('guestPracticeQuestionsPerDay'),
  guestPerIpRangePerDay: settingDefault('guestRevealsPerIpRangePerDay'),
  masteryStreak: settingDefault('mistakeMasteryStreak'),
};

const KEYS = {
  sessionSize: 'practiceSessionSize',
  guestQuestionsPerDay: 'guestPracticeQuestionsPerDay',
  guestPerIpRangePerDay: 'guestRevealsPerIpRangePerDay',
  masteryStreak: 'mistakeMasteryStreak',
} as const satisfies Record<keyof PracticeSettings, string>;

// Bounds come from the one settings registry (ADM-25 validates with the same schemas).
const BOUNDS: Record<keyof PracticeSettings, z.ZodType<number>> = {
  sessionSize: numberSetting('practiceSessionSize'),
  guestQuestionsPerDay: numberSetting('guestPracticeQuestionsPerDay'),
  guestPerIpRangePerDay: numberSetting('guestRevealsPerIpRangePerDay'),
  masteryStreak: numberSetting('mistakeMasteryStreak'),
};

export async function loadPracticeSettings(db: Db): Promise<PracticeSettings> {
  const rows = await db.appSetting.findMany({
    where: { key: { in: Object.values(KEYS) } },
    select: { key: true, value: true },
  });
  const out = { ...PRACTICE_DEFAULTS };
  for (const field of Object.keys(KEYS) as (keyof PracticeSettings)[]) {
    const r = rows.find((x) => x.key === KEYS[field]);
    const p = r ? BOUNDS[field].safeParse(r.value) : null;
    if (p?.success) out[field] = p.data;
  }
  return out;
}
