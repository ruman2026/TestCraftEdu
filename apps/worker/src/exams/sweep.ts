import type { PrismaClient } from '@hsc/db';
import { ATTEMPT_EVENT_RETENTION_DAYS, type Logger } from '@hsc/runtime';
import { sweepExpiredAttempts, type SweepResult } from '@/lib/exams/attempt';

// Exam sweeper job (PRD G.8, D.6): settle expired attempts, finalize closed late-sync windows, and once an hour delete
// AttemptEvent rows older than 180 days. Logs counts only, never attempt content.

export async function runExamSweep(cfg: {
  prisma: PrismaClient;
  log: Logger;
  now?: Date;
}): Promise<SweepResult & { eventsDeleted: number }> {
  const now = cfg.now ?? new Date();
  const swept = await sweepExpiredAttempts(cfg.prisma, now);
  let eventsDeleted = 0;
  if (now.getUTCMinutes() === 0) {
    const cutoff = new Date(now.getTime() - ATTEMPT_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    eventsDeleted = (
      await cfg.prisma.attemptEvent.deleteMany({ where: { createdAt: { lt: cutoff } } })
    ).count;
  }
  if (swept.autoSubmitted > 0 || swept.finalized > 0 || eventsDeleted > 0)
    cfg.log.info('exam sweep', { ...swept, eventsDeleted });
  return { ...swept, eventsDeleted };
}
