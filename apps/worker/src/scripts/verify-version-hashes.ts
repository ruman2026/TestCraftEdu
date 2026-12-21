import { createPrismaClient } from '@hsc/db';
import { verifyVersionHashes } from './version-hashes';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const prisma = createPrismaClient(url, 1);
  try {
    const { checked, mismatched } = await verifyVersionHashes(prisma);
    process.stdout.write(`versionHash: ${checked} checked, ${mismatched.length} mismatched\n`);
    for (const id of mismatched) process.stdout.write(`  QuestionVersion ${id}\n`);
    if (mismatched.length > 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`verify failed: ${err instanceof Error ? err.message : 'unknown'}\n`);
  process.exit(1);
});
