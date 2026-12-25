import type { PrismaClient } from '@hsc/db';
import type { Logger } from '@hsc/runtime';
import { reconcileQuestionSearch, type ReconcileResult } from '@/lib/questions/search-reconcile';
import type { Notify } from '../monitoring/telegram';

// Nightly QuestionSearch reconciliation job (PRD D.3.7, N.4.1 #10). Logs the number of repaired rows and keeps the
// last result in SystemHealth (`search.reconcile`); drift on two nights in a row raises an alert, because then
// some write path is skipping refreshQuestionSearch.

export const SEARCH_RECONCILE_KEY = 'search.reconcile';

export async function runSearchReconcile(cfg: {
  prisma: PrismaClient;
  log: Logger;
  notify: Notify;
  now?: Date;
}): Promise<ReconcileResult & { alerted: boolean }> {
  const { prisma, log, notify } = cfg;
  const started = Date.now();
  const result = await reconcileQuestionSearch(prisma);
  const prev = await prisma.systemHealth.findUnique({
    where: { key: SEARCH_RECONCILE_KEY },
    select: { detail: true },
  });
  const prevDrift =
    prev?.detail && typeof prev.detail === 'object' && 'drift' in prev.detail
      ? Number((prev.detail as { drift: unknown }).drift)
      : 0;
  const now = cfg.now ?? new Date();
  await prisma.systemHealth.upsert({
    where: { key: SEARCH_RECONCILE_KEY },
    create: { key: SEARCH_RECONCILE_KEY, lastSeenAt: now, detail: { ...result, prevDrift } },
    update: { lastSeenAt: now, detail: { ...result, prevDrift } },
  });
  const ms = Date.now() - started;
  let alerted = false;
  if (result.drift > 0) {
    log.warn('search reconcile repaired rows', { ...result, ms });
    if (prevDrift > 0) {
      alerted = true;
      await notify(
        `QuestionSearch drift two nights in a row: ${result.drift} rows repaired tonight, ${prevDrift} last night. A write path is skipping refreshQuestionSearch.`,
      );
    }
  } else {
    log.info('search reconcile clean', { ...result, ms });
  }
  return { ...result, alerted };
}
