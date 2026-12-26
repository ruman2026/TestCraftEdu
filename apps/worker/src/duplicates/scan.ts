import type { PrismaClient } from '@hsc/db';
import type { Logger } from '@hsc/runtime';
import { scanNearDuplicates } from '@/lib/questions/duplicates';

// Weekly near-duplicate scan job (PRD J.7). Looks at questions created in the last 8 days (one day of overlap, so a
// missed run does not leave a gap) and files unseen pairs for ADM-12. The SQL is bounded; see scanNearDuplicates.

export async function runDuplicateScan(cfg: {
  prisma: PrismaClient;
  log: Logger;
  sinceDays?: number;
}): Promise<{ scanned: number; filed: number }> {
  const started = Date.now();
  const result = await scanNearDuplicates(cfg.prisma, { sinceDays: cfg.sinceDays ?? 8 });
  cfg.log.info('duplicate scan finished', { ...result, ms: Date.now() - started });
  return result;
}
