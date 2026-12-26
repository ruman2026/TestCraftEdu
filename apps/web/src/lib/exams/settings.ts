import type { Prisma, PrismaClient } from '@hsc/db';
import type { z } from 'zod';
import { numberSetting, settingDefault } from '../settings/registry';

// Exam settings (PRD G.8), typed in code with defaults; an AppSetting row overrides a value, a missing or invalid
// row uses the default (the same pattern as practice settings).

type Db = PrismaClient | Prisma.TransactionClient;

export interface ExamSettings {
  /** G.8: covers network latency for saves sent just before the deadline. */
  graceSeconds: number;
  /** G.8: unranked attempts accept late-synced answers this long after the deadline. */
  unrankedLateSyncSeconds: number;
}

export const EXAM_DEFAULTS: ExamSettings = {
  graceSeconds: settingDefault('graceSeconds'),
  unrankedLateSyncSeconds: settingDefault('unrankedLateSyncSeconds'),
};

const KEYS = {
  graceSeconds: 'graceSeconds',
  unrankedLateSyncSeconds: 'unrankedLateSyncSeconds',
} as const satisfies Record<keyof ExamSettings, string>;

// Bounds come from the one settings registry (ADM-25 validates with the same schemas).
const BOUNDS: Record<keyof ExamSettings, z.ZodType<number>> = {
  graceSeconds: numberSetting('graceSeconds'),
  unrankedLateSyncSeconds: numberSetting('unrankedLateSyncSeconds'),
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
