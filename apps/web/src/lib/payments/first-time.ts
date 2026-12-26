import type { Prisma, PrismaClient } from '@hsc/db';

// "First time only" offers (P2-S10a). A plan with `firstTimeOnly` can be bought only by a student who has never paid.
// "Has paid" = an APPROVED payment, or an ACTIVE entitlement that came from a payment. A REVERSED payment (money returned,
// its entitlement revoked) does not count, and neither do free grants (ADMIN_GRANT, PROMOTION, REFERRAL): those never paid.
// STU-16 reads this to say so early; `submitPayment` re-checks it inside its transaction (the database is the authority).

type Db = PrismaClient | Prisma.TransactionClient;

export async function hasPaidBefore(db: Db, userId: string): Promise<boolean> {
  const [payment, entitlement] = await Promise.all([
    db.payment.findFirst({ where: { userId, status: 'APPROVED' }, select: { id: true } }),
    db.entitlement.findFirst({
      where: { userId, source: 'PAYMENT', status: 'ACTIVE' },
      select: { id: true },
    }),
  ]);
  return payment !== null || entitlement !== null;
}

/** A first-time payment already waiting for review: a second one would let one student win the offer twice. */
export async function hasPendingFirstTimePayment(db: Db, userId: string): Promise<boolean> {
  const n = await db.payment.count({
    where: { userId, status: 'PENDING', plan: { firstTimeOnly: true } },
    take: 1,
  });
  return n > 0;
}
