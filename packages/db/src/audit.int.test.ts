import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient, uuidv7, writeAudit } from './index';

const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 2);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('AuditLog is append-only (PRD I.7, DATABASE_SCHEMA §2)', () => {
  const id = uuidv7();
  beforeAll(async () => {
    await writeAudit(prisma, {
      actorId: null,
      actorRole: null,
      action: 'test.append',
      entityType: 'Test',
      entityId: id,
      after: { ok: true, password: 'secret-value' },
    });
  });

  it('stores masked JSON and a null actor for system actions', async () => {
    const row = await prisma.auditLog.findFirstOrThrow({ where: { entityId: id } });
    expect(row.actorId).toBeNull();
    expect(JSON.stringify(row.after)).not.toContain('secret-value');
    expect(row.after).toMatchObject({ ok: true, password: '[Redacted]' });
  });

  it('rejects UPDATE', async () => {
    await expect(
      prisma.auditLog.updateMany({ where: { entityId: id }, data: { action: 'x' } }),
    ).rejects.toThrow(/append-only/);
  });

  it('rejects DELETE', async () => {
    await expect(prisma.auditLog.deleteMany({ where: { entityId: id } })).rejects.toThrow(
      /append-only/,
    );
  });

  it('rejects TRUNCATE', async () => {
    await expect(prisma.$executeRaw`TRUNCATE "AuditLog"`).rejects.toThrow(/append-only/);
  });
});

describe('User constraints', () => {
  it('rejects a malformed referenceCode and a case-variant duplicate email', async () => {
    const mk = (email: string, referenceCode: string) =>
      prisma.user.create({ data: { displayName: 'T', email, referenceCode } });
    await prisma.user.deleteMany({ where: { email: { in: ['dup@example.com'] } } });
    await expect(mk('bad@example.com', 'abc')).rejects.toThrow();
    await expect(mk('bad2@example.com', 'ABCI23')).rejects.toThrow(); // 'I' is not in the alphabet
    await mk('dup@example.com', 'ZZ2345');
    await expect(mk('DUP@Example.com', 'ZZ2346')).rejects.toThrow();
    await prisma.user.deleteMany({ where: { email: 'dup@example.com' } });
  });
});
