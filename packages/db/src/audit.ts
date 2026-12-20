import { createHmac } from 'node:crypto';
import type { Prisma, PrismaClient, Role } from './generated/prisma/client';

export type DbClient = PrismaClient | Prisma.TransactionClient;

export interface AuditEntry {
  /** Null for the bootstrap script and system jobs. */
  actorId: string | null;
  actorRole: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  /** Already hashed with `hashIp`; the raw IP never reaches the database. */
  ipHash?: string | null;
}

const SECRET_KEY = /pass(word)?|token|secret|hash|cookie|authorization|api[-_]?key|otp/i;
const MAX_JSON_BYTES = 8 * 1024;

/** Strip secret-looking keys and cap size so before/after can never leak credentials (PRD L.9). */
export function maskForAudit(value: unknown, depth = 0): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return value;
  if (value instanceof Date) return value.toISOString();
  if (depth > 5) return '[Truncated]';
  if (Array.isArray(value))
    return value.slice(0, 50).map((v) => maskForAudit(v, depth + 1) ?? null);
  if (typeof value === 'object') {
    const out: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY.test(k) ? '[Redacted]' : maskForAudit(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

/** Masked JSON, size-capped; undefined when there is nothing to store. */
function capped(value: unknown): Prisma.InputJsonValue | undefined {
  const masked = maskForAudit(value);
  if (masked === null) return undefined;
  return JSON.stringify(masked).length > MAX_JSON_BYTES ? { _truncated: true } : masked;
}

/** HMAC-SHA256 of the client IP with a server secret (PRD D.9 "ip hash"). */
export function hashIp(ip: string, secret: string): string {
  return createHmac('sha256', secret).update(ip).digest('hex');
}

/**
 * Append one audit row. Call with the SAME transaction client as the action it records, so the
 * action and its audit commit or roll back together (PRD D.10).
 */
export async function writeAudit(db: DbClient, e: AuditEntry): Promise<void> {
  const before = capped(e.before);
  const after = capped(e.after);
  await db.auditLog.create({
    data: {
      actorId: e.actorId,
      actorRole: e.actorRole,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId,
      ...(before === undefined ? {} : { before }),
      ...(after === undefined ? {} : { after }),
      ipHash: e.ipHash ?? null,
    },
  });
}
