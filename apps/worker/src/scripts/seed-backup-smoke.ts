/**
 * Test data for scripts/backup-smoke.sh only: the Golden Dataset through the real import path, so the
 * dump has versions whose hashes the restore test can recompute. WIPES the database it points at.
 * Not bundled into the image.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadGolden } from '@/lib/golden/load';
import { goldenAcademicWorld, uploadGolden } from '@/lib/golden/test-world';
import { commit, prisma, resetWorld } from '@/lib/imports/test-support';

async function main(): Promise<void> {
  if (!process.env['TEST_DATABASE_URL']) throw new Error('TEST_DATABASE_URL is not set');
  const set = loadGolden();
  const dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-backup-smoke-'));
  try {
    await resetWorld();
    await goldenAcademicWorld(set);
    const batch = await commit(await uploadGolden(set, dir));
    if (batch.status !== 'COMMITTED') throw new Error(`import ended ${batch.status}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`seed failed: ${err instanceof Error ? err.message : 'unknown'}\n`);
  process.exit(1);
});
