import { readdir } from 'node:fs/promises';
import type { PrismaClient } from './generated/prisma/client';

export interface MigrationStatus {
  ok: boolean;
  expected: number;
  applied: number;
  missing: string[];
}

/** Names of migration directories shipped with the image (each contains migration.sql). */
export async function listExpectedMigrations(migrationsDir: string): Promise<string[]> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

/** PRD M.13: ready means every shipped migration is applied and finished in `_prisma_migrations`. */
export async function checkMigrations(
  prisma: PrismaClient,
  migrationsDir: string,
): Promise<MigrationStatus> {
  const expected = await listExpectedMigrations(migrationsDir);
  const rows = await prisma.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const applied = new Set(rows.map((r) => r.migration_name));
  const missing = expected.filter((n) => !applied.has(n));
  return { ok: missing.length === 0, expected: expected.length, applied: applied.size, missing };
}
