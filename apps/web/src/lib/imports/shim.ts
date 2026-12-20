import type { PrismaClient } from '@hsc/db';
import type { Tx } from '@/lib/academic/nodes';

/**
 * The S4/S5 question services each open their own `prisma.$transaction`. PRD D.10 needs ONE transaction per
 * imported record, so the committer hands them this view of the open transaction: `$transaction(fn)` runs `fn`
 * on the SAME transaction instead of starting another. Every other member is the transaction client itself.
 * The committer aborts the whole record (throws) whenever a service returns `ok: false`, so a half-written
 * record can never commit.
 */
export function txAsPrisma(tx: Tx): PrismaClient {
  return new Proxy(tx as unknown as PrismaClient, {
    get(_target, prop) {
      if (prop === '$transaction') return async (fn: (t: Tx) => Promise<unknown>) => fn(tx);
      const v = (tx as unknown as Record<string | symbol, unknown>)[prop];
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(tx) : v;
    },
  });
}
