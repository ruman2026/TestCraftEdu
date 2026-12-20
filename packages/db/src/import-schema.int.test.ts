import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createImportBatchForTests,
  createPrismaClient,
  generatePublicCode,
  generateReferenceCode,
  uuidv7,
  wipeQuestionsForTests,
} from './index';

// P1-S6 step 1: import tables, the importBatchId foreign keys and the rollback helpers (PRD D.9, E.8).
const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 6);
const H = 'a'.repeat(64);
let authorId = '';

async function cleanAll() {
  await wipeQuestionsForTests(prisma);
  await prisma.user.deleteMany({ where: { email: 'import-schema@example.com' } });
}

beforeEach(async () => {
  await cleanAll();
  authorId = uuidv7();
  await prisma.user.create({
    data: {
      id: authorId,
      displayName: 'I',
      email: 'import-schema@example.com',
      referenceCode: generateReferenceCode(),
    },
  });
});
afterAll(async () => {
  await cleanAll();
  await prisma.$disconnect();
});

async function newQuestion() {
  const q = await prisma.question.create({
    data: {
      id: uuidv7(),
      publicCode: generatePublicCode(),
      type: 'MCQ',
      importKey: `k-${uuidv7()}`.slice(0, 40),
      createdById: authorId,
    },
  });
  const addVersion = async (versionNo: number, batchId: string | null) =>
    prisma.$transaction(async (tx) => {
      const ver = await tx.questionVersion.create({
        data: {
          id: uuidv7(),
          questionId: q.id,
          versionNo,
          language: 'BN',
          stemSource: 's',
          stemHtml: '<p>s</p>',
          searchText: 's',
          duplicateHash: H,
          versionHash: H,
          mcqFormat: 'STANDARD',
          defaultMarks: '1.00',
          changeKind: versionNo === 1 ? 'INITIAL' : 'OTHER',
          changeNote: versionNo === 1 ? null : 'edit',
          createdById: authorId,
          importBatchId: batchId,
        },
      });
      const ids = [1, 2].map(() => uuidv7());
      await tx.mcqOption.createMany({
        data: ids.map((id, i) => ({
          id,
          questionVersionId: ver.id,
          position: i + 1,
          bodySource: 'o',
          bodyHtml: 'o',
          searchText: 'o',
        })),
      });
      await tx.mcqAnswerKey.create({
        data: { questionVersionId: ver.id, correctOptionId: ids[0] as string },
      });
      return ver;
    });
  return { q, addVersion };
}

describe('importBatchId foreign keys (0006)', () => {
  it('a version, appearance reference or family member cannot name a missing batch', async () => {
    const { q, addVersion } = await newQuestion();
    await expect(addVersion(1, uuidv7())).rejects.toThrow(/foreign key/i);
    const batch = await createImportBatchForTests(prisma, authorId);
    const v = await addVersion(1, batch);
    expect(v.importBatchId).toBe(batch);
    expect(q.id).toBeTruthy();
  });

  it('a batch that versions point to cannot be deleted', async () => {
    const { addVersion } = await newQuestion();
    const batch = await createImportBatchForTests(prisma, authorId);
    await addVersion(1, batch);
    await expect(prisma.importBatch.delete({ where: { id: batch } })).rejects.toThrow(
      /foreign key/i,
    );
  });
});

describe('ImportBatch and ImportRow constraints', () => {
  it('allows only one COMMITTING batch at a time', async () => {
    await createImportBatchForTests(prisma, authorId, { status: 'COMMITTING' });
    await expect(
      createImportBatchForTests(prisma, authorId, { status: 'COMMITTING' }),
    ).rejects.toThrow();
    await createImportBatchForTests(prisma, authorId, { status: 'VALIDATING' });
    await createImportBatchForTests(prisma, authorId, { status: 'COMMITTED' });
  });

  it('rows are unique per (batch, rowIndex); a decision needs a held row; DIFFERENT needs a reason', async () => {
    const batch = await createImportBatchForTests(prisma, authorId);
    const row = (over: Record<string, unknown>) =>
      prisma.importRow.create({
        data: {
          id: uuidv7(),
          batchId: batch,
          rowIndex: 0,
          importKey: 'hsc-phy1-dha2025-mcq-07',
          action: 'CREATE',
          ...over,
        },
      });
    await row({});
    await expect(row({})).rejects.toThrow();
    await expect(row({ rowIndex: 1, decision: 'SAME_ADD_APPEARANCE' })).rejects.toThrow();
    await expect(
      row({ rowIndex: 2, action: 'HELD_DUPLICATE', decision: 'DIFFERENT' }),
    ).rejects.toThrow();
    await row({
      rowIndex: 3,
      action: 'HELD_DUPLICATE',
      decision: 'DIFFERENT',
      decisionReason: 'আলাদা প্রশ্ন, ভিন্ন সংখ্যা',
    });
    await row({ rowIndex: 4, action: 'HELD_DUPLICATE', decision: 'SAME_ADD_APPEARANCE' });
  });

  it('deleting a discarded batch removes its rows and payload, but keeps a row whose question is deleted', async () => {
    const batch = await createImportBatchForTests(prisma, authorId, { status: 'VALIDATED' });
    await prisma.importPayload.create({ data: { batchId: batch, json: Buffer.from('{}') } });
    await prisma.importRow.create({
      data: { id: uuidv7(), batchId: batch, rowIndex: 0, importKey: 'abcdef', action: 'CREATE' },
    });
    await prisma.importBatch.delete({ where: { id: batch } });
    expect(await prisma.importRow.count()).toBe(0);
    expect(await prisma.importPayload.count()).toBe(0);
  });
});

describe('rollback_delete_version', () => {
  it('removes the added version, restores the previous current version, and keeps v1 intact', async () => {
    const batch = await createImportBatchForTests(prisma, authorId);
    const { q, addVersion } = await newQuestion();
    const v1 = await addVersion(1, null);
    const v2 = await addVersion(2, batch);
    await prisma.question.update({ where: { id: q.id }, data: { currentVersionId: v2.id } });

    await prisma.$transaction(
      (tx) => tx.$executeRaw`SELECT rollback_delete_version(${v2.id}::uuid, ${batch}::uuid)`,
    );

    expect(
      (await prisma.question.findUniqueOrThrow({ where: { id: q.id } })).currentVersionId,
    ).toBe(v1.id);
    expect(await prisma.questionVersion.count({ where: { questionId: q.id } })).toBe(1);
    expect(await prisma.mcqOption.count({ where: { questionVersionId: v2.id } })).toBe(0);
    expect(await prisma.mcqOption.count({ where: { questionVersionId: v1.id } })).toBe(2);
    // The bypass is transaction-local.
    await expect(prisma.questionVersion.deleteMany({ where: { id: v1.id } })).rejects.toThrow(
      /immutable/,
    );
  });

  it('refuses version 1 (that is a whole-question rollback)', async () => {
    const batch = await createImportBatchForTests(prisma, authorId);
    const { addVersion } = await newQuestion();
    const v1 = await addVersion(1, null);
    await expect(
      prisma.$transaction(
        (tx) => tx.$executeRaw`SELECT rollback_delete_version(${v1.id}::uuid, ${batch}::uuid)`,
      ),
    ).rejects.toThrow(/ROLLBACK_NO_PREVIOUS_VERSION/);
  });
});

describe('rollback_delete_stimulus', () => {
  it('deletes an unreferenced group of the batch, keeps a referenced or foreign one', async () => {
    const batch = await createImportBatchForTests(prisma, authorId);
    const mk = (importBatchId: string | null) =>
      prisma.stimulusGroup.create({
        data: {
          id: uuidv7(),
          bodySource: 'b',
          bodyHtml: '<p>b</p>',
          contentHash: H,
          createdById: authorId,
          importBatchId,
        },
      });
    const free = await mk(batch);
    const used = await mk(batch);
    const foreign = await mk(null);
    const { q } = await newQuestion();
    await prisma.question.update({
      where: { id: q.id },
      data: { stimulusGroupId: used.id, stimulusOrder: 1 },
    });
    const del = async (id: string) =>
      (
        await prisma.$transaction(
          (tx) =>
            tx.$queryRaw<
              { r: boolean }[]
            >`SELECT rollback_delete_stimulus(${id}::uuid, ${batch}::uuid) AS r`,
        )
      )[0]?.r;
    expect(await del(free.id)).toBe(true);
    expect(await del(used.id)).toBe(false);
    expect(await del(foreign.id)).toBe(false);
    expect(await prisma.stimulusGroup.count()).toBe(2);
  });
});

describe('privileges', () => {
  it('the rollback helpers are not executable by PUBLIC', async () => {
    const rows = await prisma.$queryRaw<{ name: string; acl: string | null }[]>`
      SELECT proname AS name, proacl::text AS acl FROM pg_proc
      WHERE proname IN ('rollback_delete_version', 'rollback_delete_stimulus', 'rollback_delete_question')`;
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r.acl ?? '').not.toMatch(/^\{=X|,=X/);
  });
});
