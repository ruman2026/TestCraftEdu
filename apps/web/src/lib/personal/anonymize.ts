import { writeAudit, type PrismaClient } from '@hsc/db';
import { ACCOUNT_RETENTION_DAYS } from '@hsc/runtime';
import { lockUser } from '../plans/limits';

// Account-deletion completion (PRD C.1, OV-20; P2-S10a). `requestAccountDeletion` marks the account `DELETED` and records
// `deleteRequestedAt`; thirty days later the nightly worker job calls this to scrub the personal data. What is kept, on
// purpose: the `User` row itself (every foreign key points at it), payments (amount, trxId, plan, status, the bKash
// reference code: bookkeeping that PRD I.7 retains), entitlements, and the append-only audit tables (they cannot be
// rewritten; they hold ids and hashes, never an email or a number). What goes: display name, email, avatar, HSC year, group,
// every sign-in credential (Account, Session, Verification rows), the sender's phone number and IP hash on payments, and
// the free-text comment of the student's own mistake reports.

/** `Payment.senderMsisdn` must keep matching `^01[3-9][0-9]{8}$` (CHECK msisdn_format): a fixed, obviously fake number. */
export const ANONYMIZED_MSISDN = '01300000000';
export const ANONYMIZED_NAME = 'Deleted user';
/** `.invalid` is reserved (RFC 2606): the address can never receive mail or collide with a real one. */
export const anonymizedEmail = (userId: string) => `deleted+${userId}@deleted.invalid`;

const DAY_MS = 24 * 60 * 60 * 1000;
export const ANONYMIZE_BATCH = 50;
/** One run never scrubs more than this many accounts, so a backlog is spread over several nights. */
export const ANONYMIZE_MAX_PER_RUN = 500;

export interface AnonymizeResult {
  anonymized: number;
  /** Rows another run (or a restore) had already handled, or that no longer qualified. */
  skipped: number;
}

/** Scrub one account. Returns false when it no longer qualifies (not DELETED, or already anonymised). */
export async function anonymizeAccount(
  prisma: PrismaClient,
  userId: string,
  now: Date = new Date(),
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const u = await tx.user.findFirst({
      where: { id: userId, status: 'DELETED', anonymizedAt: null },
      select: { email: true },
    });
    if (!u) return false;
    const [verifications, accounts, sessions, payments, reports] = await Promise.all([
      // Password-reset and email-verification rows name the address or hold the user id as their value.
      tx.verification.deleteMany({
        where: { OR: [{ identifier: { contains: u.email } }, { value: userId }] },
      }),
      tx.account.deleteMany({ where: { userId } }),
      tx.session.deleteMany({ where: { userId } }),
      tx.payment.updateMany({
        where: { userId },
        data: { senderMsisdn: ANONYMIZED_MSISDN, ipHash: null },
      }),
      tx.mistakeReport.updateMany({
        where: { userId, comment: { not: null } },
        data: { comment: null },
      }),
    ]);
    await tx.user.update({
      where: { id: userId },
      data: {
        displayName: ANONYMIZED_NAME,
        email: anonymizedEmail(userId),
        emailVerified: false,
        image: null,
        hscYear: null,
        groupId: null,
        anonymizedAt: now,
      },
    });
    await writeAudit(tx, {
      actorId: null,
      actorRole: null,
      action: 'account.anonymized',
      entityType: 'User',
      entityId: userId,
      after: {
        verifications: verifications.count,
        accounts: accounts.count,
        sessions: sessions.count,
        payments: payments.count,
        reportComments: reports.count,
      },
    });
    return true;
  });
}

/**
 * Anonymise every `DELETED` account whose request is at least `retentionDays` old, oldest first, one transaction per
 * account (a failure leaves that account for tomorrow and never rolls back the others). Bounded: batches of 50, at most
 * 500 per run.
 */
export async function anonymizeDeletedAccounts(
  prisma: PrismaClient,
  opts: {
    now?: Date;
    retentionDays?: number;
    log?: (msg: string, fields: Record<string, unknown>) => void;
  } = {},
): Promise<AnonymizeResult> {
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - (opts.retentionDays ?? ACCOUNT_RETENTION_DAYS) * DAY_MS);
  let anonymized = 0;
  let skipped = 0;
  const failed = new Set<string>();
  while (anonymized + skipped < ANONYMIZE_MAX_PER_RUN) {
    const batch = await prisma.user.findMany({
      where: {
        status: 'DELETED',
        anonymizedAt: null,
        deleteRequestedAt: { lte: cutoff },
        ...(failed.size ? { id: { notIn: [...failed] } } : {}),
      },
      orderBy: { deleteRequestedAt: 'asc' },
      select: { id: true },
      take: ANONYMIZE_BATCH,
    });
    if (batch.length === 0) break;
    for (const { id } of batch) {
      try {
        if (await anonymizeAccount(prisma, id, now)) anonymized += 1;
        else skipped += 1;
      } catch (err) {
        failed.add(id);
        opts.log?.('account anonymise failed', { userId: id, err: String(err) });
      }
    }
  }
  return { anonymized, skipped };
}
