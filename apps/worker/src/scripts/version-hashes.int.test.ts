import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGolden } from '@/lib/golden/load';
import { goldenAcademicWorld, uploadGolden } from '@/lib/golden/test-world';
import { commit, prisma, resetWorld, wipe } from '@/lib/imports/test-support';
import { verifyVersionHashes } from './version-hashes';

// The restore test's hash check is only worth something if it rebuilds exactly what the import hashed.
const set = loadGolden();
let dir: string;

beforeAll(async () => {
  await resetWorld();
  await goldenAcademicWorld(set);
  dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-hashes-'));
  await commit(await uploadGolden(set, dir));
}, 60_000);
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await wipe();
  await prisma.$disconnect();
});

describe('verifyVersionHashes', () => {
  it('reproduces the hash of every imported Golden Dataset version', async () => {
    const total = await prisma.questionVersion.count();
    expect(await verifyVersionHashes(prisma, 10_000)).toEqual({ checked: total, mismatched: [] });
  });

  it('reports a version whose stored content no longer matches', async () => {
    const option = await prisma.mcqOption.findFirstOrThrow({
      select: { id: true, questionVersionId: true },
    });
    // Only the owner can get past immutability, by switching the trigger off.
    await prisma.$transaction([
      prisma.$executeRaw`ALTER TABLE "McqOption" DISABLE TRIGGER USER`,
      prisma.$executeRaw`UPDATE "McqOption" SET "bodySource" = 'tampered' WHERE id = ${option.id}::uuid`,
      prisma.$executeRaw`ALTER TABLE "McqOption" ENABLE TRIGGER USER`,
    ]);
    const r = await verifyVersionHashes(prisma, 10_000);
    expect(r.mismatched).toEqual([option.questionVersionId]);
  });
});
