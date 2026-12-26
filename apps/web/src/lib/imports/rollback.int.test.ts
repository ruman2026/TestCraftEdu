import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '@hsc/db';
import { makeUser } from '@/lib/auth/test-helpers';
import { DomainError } from '@/lib/auth/errors';
import {
  PENDING_REFERENCE_TABLES,
  beginRollback,
  coveredReferenceTables,
  previewRollback,
  runRollback,
} from './rollback';
import {
  admin,
  appearance,
  commit,
  cq,
  file,
  importFile,
  mapping,
  mcq,
  prisma,
  resetWorld,
  rowsOf,
  upload,
  wipe,
} from './test-support';

/**
 * Tables that point at Question or QuestionVersion but are NOT reference checks: they are children the
 * rollback functions delete themselves, or bookkeeping that is rebuilt or detached. The guard test fails when a
 * new table with such a foreign key appears that is in neither this list nor a registered check (rollback.ts).
 * The list lives in this test, not in rollback.ts, so the answer-table leak guard (answer-tables.test.ts) stays strict
 * about application code, so a
 * Phase 2/3 slice cannot add Bookmark, ExamQuestion, AttemptItem, ... and forget its rollback check.
 */
const ROLLBACK_INTERNAL_TABLES: readonly string[] = [
  'QuestionVersion', // the versions themselves
  'McqOption',
  'McqAnswerKey',
  'QuestionExplanation',
  'OptionExplanation',
  'CqSubQuestion',
  'CqSubQuestionAnswer',
  'QuestionVersionAsset',
  'QuestionSearch', // rebuilt or deleted with the question
  'QuestionAcademicMapping', // deleted with the question
  'FamilyMember', // checked below (membership of another batch)
  'QuestionFamily', // representativeQuestionId, reassigned by release_family_member()
  'QuestionAppearance', // checked below
  'ImportRow', // ON DELETE SET NULL: the report keeps its own copy
  'DuplicatePair', // ON DELETE CASCADE (0018): a suggestion about two questions goes with either of them
  'Question', // currentVersionId / the question row itself
];

// N.4.1 fix #6 and PRD E.8 step 6: unreferenced → deleted in order with no FK error; referenced → archived or
// kept; added-version rollback restores the previous current version. Phase 2/3 tables are not built yet, so
// their checks are covered by the guard test below instead of stub tables.
beforeEach(resetWorld);
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

const rollback = async (batchId: string) => {
  const p = await beginRollback(prisma, admin, batchId);
  if (!p.ok) throw new Error(`rollback refused: ${p.error}`);
  await runRollback(prisma, batchId, admin.id);
  return prisma.importBatch.findUniqueOrThrow({ where: { id: batchId } });
};
const resultOf = async (batchId: string, key: string) =>
  (await prisma.importRow.findFirstOrThrow({ where: { batchId, importKey: key } }))
    .rollbackResult as { outcome: string; reasons: string[] };

const full = (n: number) =>
  mcq(n, {
    mappings: [mapping],
    appearances: [appearance(n)],
    family: { familyKey: 'phy1-kinetic-energy-basic', variantType: 'NUMBERS_CHANGED' },
  });

describe('rollback of created questions', () => {
  it('deletes unreferenced questions with their whole history and leaves no rows behind', async () => {
    const r = await importFile(
      file([full(1), full(2), cq(1, { appearances: [appearance(1, { section: 'CQ' })] })], {
        stimuli: [{ stimulusKey: 'hsc-phy1-dha2025-stim-03', body: 'উদ্দীপক $x$' }],
      }),
    );
    expect(r.batch.status).toBe('COMMITTED');
    const preview = await previewRollback(prisma, admin, r.batchId);
    expect(preview.ok && preview.preview).toMatchObject({ deleted: 3, archived: 0 });
    const auditBefore = await prisma.auditLog.count({
      where: { action: 'import.rollback.deleted' },
    });

    const done = await rollback(r.batchId);
    expect(done.status).toBe('ROLLED_BACK');
    expect(done.rolledBackAt).not.toBeNull();
    for (const t of [
      'question',
      'questionVersion',
      'mcqOption',
      'cqSubQuestion',
      'questionAppearance',
      'questionAcademicMapping',
      'familyMember',
      'questionSearch',
    ] as const)
      expect(await (prisma[t] as unknown as { count: () => Promise<number> }).count()).toBe(0);
    expect((await resultOf(r.batchId, 'hsc-phy1-dha2025-mcq-01')).outcome).toBe('DELETED');
    expect(await prisma.importRow.count({ where: { batchId: r.batchId } })).toBe(3); // the report stays
    expect(
      (await prisma.auditLog.count({ where: { action: 'import.rollback.deleted' } })) - auditBefore,
    ).toBe(3);
  });

  it('deletes the passage group last, only when nothing else uses it', async () => {
    const stim = { stimulusKey: 'hsc-phy1-dha2025-stim-03', body: 'উদ্দীপক $x$' };
    const m = (n: number) => mcq(10 + n, { stimulus: { stimulusKey: stim.stimulusKey, order: n } });
    const r = await importFile(file([m(1), m(2)], { stimuli: [stim] }));
    expect(await prisma.stimulusGroup.count()).toBe(1);
    await rollback(r.batchId);
    expect(await prisma.stimulusGroup.count()).toBe(0);
    expect(await prisma.question.count()).toBe(0);
  });

  it('archives a question that another batch gave an appearance, a family or a version (never an FK error)', async () => {
    const a = await importFile(file([mcq(1), mcq(2), mcq(3)]));
    // another batch adds an appearance to #1, a family to #2, a new version to #3
    const b = await importFile(
      file([
        mcq(1, { appearances: [appearance(1)] }),
        mcq(2, { family: { familyKey: 'phy1-kinetic-energy-basic', variantType: 'REWORDED' } }),
        {
          ...mcq(3, { explanation: { tier: 1, concept: 'নতুন ব্যাখ্যা', origin: 'HUMAN' } }),
          changeNote: 'ব্যাখ্যা',
          changeKind: 'EXPLANATION',
        },
      ]),
    );
    expect(b.batch.status).toBe('COMMITTED');
    const preview = await previewRollback(prisma, admin, a.batchId);
    expect(preview.ok && preview.preview).toMatchObject({ deleted: 0, archived: 3 });

    const done = await rollback(a.batchId);
    expect(done.status).toBe('ROLLED_BACK');
    expect(await prisma.question.count({ where: { status: 'ARCHIVED' } })).toBe(3);
    expect(await prisma.questionVersion.count()).toBe(4);
    const one = await resultOf(a.batchId, 'hsc-phy1-dha2025-mcq-01');
    expect(one.outcome).toBe('ARCHIVED');
    expect(one.reasons.join(' ')).toMatch(/outside this import/);
    expect((await resultOf(a.batchId, 'hsc-phy1-dha2025-mcq-03')).reasons.join(' ')).toMatch(
      /version/,
    );
  });

  it('keeps the batch s own appearances out of the reference check', async () => {
    const r = await importFile(file([full(1)]));
    expect(await prisma.questionAppearance.count()).toBe(1);
    await rollback(r.batchId);
    expect(await prisma.questionAppearance.count()).toBe(0);
    expect(await prisma.examSource.count()).toBe(1); // sources are shared structure, not question content
  });
});

describe('rollback of versions added to existing questions', () => {
  it('removes the added version and restores the previous current version', async () => {
    await importFile(file([mcq(1)]));
    const q = await prisma.question.findUniqueOrThrow({
      where: { importKey: 'hsc-phy1-dha2025-mcq-01' },
    });
    const v1 = q.currentVersionId;
    const changed = {
      ...mcq(1, { explanation: { tier: 1, concept: 'সংশোধিত', origin: 'HUMAN' } }),
      changeNote: 'সংশোধন',
      changeKind: 'EXPLANATION',
    };
    const b = await importFile(file([changed]));
    const after = await prisma.question.findUniqueOrThrow({ where: { id: q.id } });
    expect(after.currentVersionId).not.toBe(v1); // DRAFT questions go live with the new version

    const preview = await previewRollback(prisma, admin, b.batchId);
    expect(preview.ok && preview.preview).toMatchObject({ versionsDeleted: 1, versionsKept: 0 });
    await rollback(b.batchId);
    const restored = await prisma.question.findUniqueOrThrow({ where: { id: q.id } });
    expect(restored.currentVersionId).toBe(v1);
    expect(await prisma.questionVersion.count({ where: { questionId: q.id } })).toBe(1);
    expect(
      await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: q.id } }),
    ).toMatchObject({ currentVersionId: v1 });
    expect((await resultOf(b.batchId, 'hsc-phy1-dha2025-mcq-01')).outcome).toBe('VERSION_DELETED');
  });

  it('keeps a version that a later version or an outside appearance depends on, and says why', async () => {
    await importFile(file([mcq(1)]));
    const v2 = {
      ...mcq(1, { explanation: { tier: 1, concept: 'দ্বিতীয়', origin: 'HUMAN' } }),
      changeNote: 'ক',
      changeKind: 'OTHER',
    };
    const v3 = {
      ...mcq(1, { explanation: { tier: 1, concept: 'তৃতীয়', origin: 'HUMAN' } }),
      changeNote: 'খ',
      changeKind: 'OTHER',
    };
    const second = await importFile(file([v2]));
    await importFile(file([v3]));
    const preview = await previewRollback(prisma, admin, second.batchId);
    expect(preview.ok && preview.preview).toMatchObject({ versionsDeleted: 0, versionsKept: 1 });
    await rollback(second.batchId);
    expect(await prisma.questionVersion.count()).toBe(3);
    expect((await resultOf(second.batchId, 'hsc-phy1-dha2025-mcq-01')).outcome).toBe(
      'VERSION_KEPT',
    );
  });
});

describe('rollback rules', () => {
  it('is refused for a batch that is not committed, and for staff below Content Admin', async () => {
    const r = await upload(file([mcq(1)]));
    expect(await beginRollback(prisma, admin, r.batchId)).toEqual({
      ok: false,
      error: 'wrong_status',
    });
    await commit(r.batchId);
    const editor = await makeUser(prisma, { roles: ['CONTENT_EDITOR'] });
    await expect(beginRollback(prisma, editor, r.batchId)).rejects.toBeInstanceOf(DomainError);
    await expect(previewRollback(prisma, editor, r.batchId)).rejects.toBeInstanceOf(DomainError);
    expect((await rollback(r.batchId)).status).toBe('ROLLED_BACK');
    expect(await beginRollback(prisma, admin, r.batchId)).toEqual({
      ok: false,
      error: 'wrong_status',
    });
  });

  it('a row of an ERROR batch is not touched and the rows report themselves', async () => {
    const r = await importFile(
      file([mcq(1), mcq(2, { options: [{ text: 'ক' }, { text: '$\\fracc$' }] })]),
    );
    expect(r.batch.status).toBe('PARTIAL');
    expect((await rollback(r.batchId)).status).toBe('ROLLED_BACK');
    expect((await rowsOf(r.batchId)).map((x) => x.rollbackResult)).toEqual([
      { outcome: 'DELETED', reasons: [] },
      null,
    ]);
  });
});

describe('reference-check guard (Phase 2/3 plug-in point)', () => {
  it('every table with a foreign key into Question or QuestionVersion is internal or has a registered check', async () => {
    const rows = await prisma.$queryRaw<Array<{ tbl: string }>>`
      SELECT DISTINCT c.conrelid::regclass::text AS tbl
      FROM pg_constraint c
      WHERE c.contype = 'f' AND c.confrelid IN ('"Question"'::regclass, '"QuestionVersion"'::regclass)`;
    const known = new Set([...ROLLBACK_INTERNAL_TABLES, ...coveredReferenceTables()]);
    const unknown = rows.map((r) => r.tbl.replaceAll('"', '')).filter((t) => !known.has(t));
    // When a slice adds Bookmark, ExamQuestion, ... with a foreign key into Question/QuestionVersion this fails
    // until it calls registerQuestionReferenceCheck / registerVersionReferenceCheck (rollback.ts).
    expect(unknown).toEqual([]);
  });

  it('lists the Phase 2/3 tables E.8 names, none of which exist yet', async () => {
    const existing = await prisma.$queryRaw<Array<{ t: string }>>`
      SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public'`;
    const present = new Set(existing.map((e) => e.t));
    const built = PENDING_REFERENCE_TABLES.filter((t) => present.has(t));
    // Once a table is built its slice must register a check and remove it from PENDING_REFERENCE_TABLES.
    expect(built.filter((t) => !coveredReferenceTables().includes(t))).toEqual([]);
    expect(uuidv7()).toBeTruthy();
  });
});
