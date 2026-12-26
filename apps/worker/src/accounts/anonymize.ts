import type { PrismaClient } from '@hsc/db';
import type { Logger } from '@hsc/runtime';
import { anonymizeDeletedAccounts, type AnonymizeResult } from '@/lib/personal/anonymize';

// Nightly job (PRD C.1, OV-20): anonymise accounts whose deletion request is 30+ days old. Logs counts and ids only,
// never a name, email or phone number.

export async function runAccountAnonymize(cfg: {
  prisma: PrismaClient;
  log: Logger;
  now?: Date;
}): Promise<AnonymizeResult> {
  const started = Date.now();
  const result = await anonymizeDeletedAccounts(cfg.prisma, {
    ...(cfg.now ? { now: cfg.now } : {}),
    log: (msg, fields) => cfg.log.error(msg, fields),
  });
  if (result.anonymized > 0 || result.skipped > 0)
    cfg.log.info('account anonymise finished', { ...result, ms: Date.now() - started });
  return result;
}
