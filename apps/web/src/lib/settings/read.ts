import type { Prisma, PrismaClient } from '@hsc/db';
import { numberSetting, settingDefault, type SettingKey } from './registry';

type Db = PrismaClient | Prisma.TransactionClient;

/** One numeric setting: the stored value when valid, else the registry default (the same rule every loader follows). */
export async function readNumberSetting(
  db: Db,
  key: Extract<
    SettingKey,
    | 'pendingPaymentsMax'
    | 'defaultFreeChapterPreviewPercent'
    | 'premiumDailyExamFairUseCap'
    | 'dailyDistinctQuestionCap'
  >,
): Promise<number> {
  const row = await db.appSetting.findUnique({ where: { key }, select: { value: true } });
  const p = row ? numberSetting(key).safeParse(row.value) : null;
  return p?.success ? p.data : settingDefault(key);
}
