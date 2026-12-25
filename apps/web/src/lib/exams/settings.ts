import type { Prisma, PrismaClient } from '@hsc/db';
import { z } from 'zod';

// Exam settings (PRD G.8, L.4), typed in code with defaults; an AppSetting row overrides a value, a missing or invalid
// row uses the default (the same pattern as practice settings).

type Db = PrismaClient | Prisma.TransactionClient;

export interface ExamSettings {
  /** G.8: covers network latency for saves sent just before the deadline. */
  graceSeconds: number;
  /** G.8: unranked attempts accept late-synced answers this long after the deadline. */
  unrankedLateSyncSeconds: number;
  /** L.4: exam save requests per attempt per hour. */
  savesPerHourPerAttempt: number;
}

export const EXAM_DEFAULTS: ExamSettings = {
  graceSeconds: 30,
  unrankedLateSyncSeconds: 900,
  savesPerHourPerAttempt: 1_200,
};

const KEYS = {
  graceSeconds: 'graceSeconds',
  unrankedLateSyncSeconds: 'unrankedLateSyncSeconds',
  savesPerHourPerAttempt: 'examSavesPerHourPerAttempt',
} as const satisfies Record<keyof ExamSettings, string>;

const BOUNDS: Record<keyof ExamSettings, z.ZodNumber> = {
  graceSeconds: z.number().int().min(0).max(300),
  unrankedLateSyncSeconds: z.number().int().min(0).max(86_400),
  savesPerHourPerAttempt: z.number().int().min(60).max(100_000),
};

export async function loadExamSettings(db: Db): Promise<ExamSettings> {
  const rows = await db.appSetting.findMany({
    where: { key: { in: Object.values(KEYS) } },
    select: { key: true, value: true },
  });
  const out = { ...EXAM_DEFAULTS };
  for (const field of Object.keys(KEYS) as (keyof ExamSettings)[]) {
    const r = rows.find((x) => x.key === KEYS[field]);
    const p = r ? BOUNDS[field].safeParse(r.value) : null;
    if (p?.success) out[field] = p.data;
  }
  return out;
}
