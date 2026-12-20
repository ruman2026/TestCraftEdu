import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkMigrations,
  createPrismaClient,
  isHealthFresh,
  isUuidV7,
  touchSystemHealth,
} from './index';

const url = process.env['TEST_DATABASE_URL'] ?? '';
const migrationsDir = path.resolve(import.meta.dirname, '../prisma/migrations');
const prisma = createPrismaClient(url, 2);

beforeAll(async () => {
  await prisma.systemHealth.deleteMany();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('migrations check (PRD M.13)', () => {
  it('is ok after migrate deploy', async () => {
    const s = await checkMigrations(prisma, migrationsDir);
    expect(s).toMatchObject({ ok: true, missing: [] });
    expect(s.expected).toBeGreaterThan(0);
  });

  it('reports a shipped migration that is not applied', async () => {
    const fake = path.resolve(import.meta.dirname, '../../../tests/fixtures/migrations-ahead');
    const s = await checkMigrations(prisma, fake);
    expect(s.ok).toBe(false);
    expect(s.missing).toContain('9999_not_applied');
  });
});

describe('SystemHealth', () => {
  it('generates UUIDv7 ids client-side via Prisma', async () => {
    await touchSystemHealth(prisma, 'test.key');
    const row = await prisma.systemHealth.findUniqueOrThrow({ where: { key: 'test.key' } });
    expect(isUuidV7(row.id)).toBe(true);
  });

  it('upsert keeps one row per key and freshness follows lastSeenAt', async () => {
    const t0 = new Date('2026-01-01T00:00:00Z');
    await touchSystemHealth(prisma, 'hb', { pid: 1 }, t0);
    await touchSystemHealth(prisma, 'hb', { pid: 2 }, t0);
    expect(await prisma.systemHealth.count({ where: { key: 'hb' } })).toBe(1);
    expect(await isHealthFresh(prisma, 'hb', 90, new Date(t0.getTime() + 60_000))).toBe(true);
    expect(await isHealthFresh(prisma, 'hb', 90, new Date(t0.getTime() + 120_000))).toBe(false);
    expect(await isHealthFresh(prisma, 'missing', 90)).toBe(false);
  });
});
