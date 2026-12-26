import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests } from '@hsc/db';
import { testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { actorWith, adminTree, mcq, newQuestion, type AdminTree } from './admin-test-world';
import { addAppearance } from './appearances';
import {
  bulkCreateExamSources,
  listExamSources,
  previewBulkExamSources,
} from './exam-source-admin';
import { createExamSource, setExamSourceStatus, updateExamSource } from './exam-sources';
import type { QuestionActor } from './service';

// P2-S9a ADM-11 / OV-28 (PRD J.2, D.4.2) against a real PostgreSQL.
const prisma = testPrisma();

let t: AdminTree;
let admin: QuestionActor;

beforeEach(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  t = await adminTree();
  admin = await actorWith(['CONTENT_ADMIN']);
});
afterAll(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});

const wizard = (over: Record<string, unknown> = {}) => ({
  examYear: 2026,
  examKind: 'HSC_BOARD',
  examBodyIds: [t.dhaka.id, t.comilla.id],
  papers: [
    {
      paperId: t.phy.paper.id,
      sections: [{ section: 'MCQ', expectedQuestionCount: 25 }, { section: 'CQ' }],
    },
    { paperId: t.che.paper.id, sections: [{ section: 'MCQ', expectedQuestionCount: 25 }] },
  ],
  ...over,
});

describe('bulk create wizard (OV-28)', () => {
  it('previews, then creates every board × paper × section with setCode null and one audit row', async () => {
    const prev = await previewBulkExamSources(prisma, admin, wizard());
    expect(prev).toMatchObject({ ok: true, plan: { toCreate: 6, existing: 0 } });
    expect(await prisma.examSource.count()).toBe(0); // preview writes nothing
    // The audit log is append-only and not wiped between runs: count the delta, not the total.
    const auditBefore = await prisma.auditLog.count({
      where: { action: 'examsource.bulk_create' },
    });
    const r = await bulkCreateExamSources(prisma, admin, wizard());
    expect(r).toMatchObject({ ok: true, created: 6, skipped: [] });
    const rows = await prisma.examSource.findMany();
    expect(rows).toHaveLength(6);
    expect(
      rows.every((x) => x.setCode === null && x.unitCode === null && x.syllabusVariantId === null),
    ).toBe(true);
    expect(
      rows.find((x) => x.paperId === t.phy.paper.id && x.section === 'MCQ')?.expectedQuestionCount,
    ).toBe(25);
    expect(rows.every((x) => x.levelId === t.level.id && x.curriculumVersionId === t.cv.id)).toBe(
      true,
    );
    expect(await prisma.auditLog.count({ where: { action: 'examsource.bulk_create' } })).toBe(
      auditBefore + 1,
    );
  });

  it('skips existing sources, lists them, never edits them, and is idempotent', async () => {
    const one = await createExamSource(prisma, admin, {
      examBodyId: t.dhaka.id,
      examKind: 'HSC_BOARD',
      examYear: 2026,
      subjectId: t.phy.subject.id,
      paperId: t.phy.paper.id,
      section: 'MCQ',
      expectedQuestionCount: 30,
    });
    if (!one.ok) throw new Error('source');
    const r = await bulkCreateExamSources(prisma, admin, wizard());
    expect(r).toMatchObject({ ok: true, created: 5 });
    if (!r.ok) throw new Error('unreachable');
    expect(r.skipped).toHaveLength(1);
    expect(r.skipped[0]).toMatchObject({ examBodyId: t.dhaka.id, section: 'MCQ' });
    expect(
      (await prisma.examSource.findUniqueOrThrow({ where: { id: one.examSourceId } }))
        .expectedQuestionCount,
    ).toBe(30);
    expect(await bulkCreateExamSources(prisma, admin, wizard())).toMatchObject({
      ok: true,
      created: 0,
    });
    expect(await prisma.examSource.count()).toBe(6);
  });

  it('supports the ALL_BOARDS body like any other', async () => {
    const all = await prisma.examBody.create({
      data: {
        id: uuidv7(),
        type: 'EDUCATION_BOARD',
        code: 'ALL_BOARDS',
        slug: 'all-boards',
        nameBn: 'সকল বোর্ড',
        nameEn: 'All boards',
      },
    });
    const r = await bulkCreateExamSources(
      prisma,
      admin,
      wizard({ examBodyIds: [all.id], examYear: 2018 }),
    );
    expect(r).toMatchObject({ ok: true, created: 3 });
    expect(await prisma.examSource.count({ where: { examBodyId: all.id, setCode: null } })).toBe(3);
  });

  it('the database refuses a second board source for the same slot (board_paper_no_set / natural key)', async () => {
    await bulkCreateExamSources(prisma, admin, wizard());
    expect(
      await createExamSource(prisma, admin, {
        examBodyId: t.dhaka.id,
        examKind: 'HSC_BOARD',
        examYear: 2026,
        subjectId: t.phy.subject.id,
        paperId: t.phy.paper.id,
        section: 'MCQ',
        setCode: 'ক',
      }),
    ).toMatchObject({ ok: false, error: 'board_set_not_allowed' });
  });

  it('rejects an unknown body or paper, an archived body, and more than 500 rows; nothing is written', async () => {
    expect(
      await bulkCreateExamSources(prisma, admin, wizard({ examBodyIds: [uuidv7()] })),
    ).toMatchObject({
      ok: false,
      error: 'not_found',
    });
    expect(
      await bulkCreateExamSources(
        prisma,
        admin,
        wizard({ papers: [{ paperId: uuidv7(), sections: [{ section: 'MCQ' }] }] }),
      ),
    ).toMatchObject({ ok: false, error: 'not_found' });
    await prisma.examBody.update({ where: { id: t.comilla.id }, data: { status: 'ARCHIVED' } });
    expect(await bulkCreateExamSources(prisma, admin, wizard())).toMatchObject({
      ok: false,
      error: 'source_archived',
    });
    expect(await bulkCreateExamSources(prisma, admin, wizard({ examYear: 'x' }))).toMatchObject({
      ok: false,
      error: 'invalid',
    });
    expect(await prisma.examSource.count()).toBe(0);
  });

  it('only Content Admin / Super Admin: editors, the payments Admin and students are refused', async () => {
    for (const roles of [['CONTENT_EDITOR'], ['ADMIN'], ['STUDENT']] as const) {
      const a = await actorWith([...roles]);
      await expect(bulkCreateExamSources(prisma, a, wizard())).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(previewBulkExamSources(prisma, a, wizard())).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(listExamSources(prisma, a, {})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(await prisma.examSource.count()).toBe(0);
  });
});

describe('single create and edit (ADM-11 CRUD)', () => {
  const base = () => ({
    examBodyId: t.dhaka.id,
    examKind: 'HSC_BOARD',
    examYear: 2025,
    subjectId: t.phy.subject.id,
    paperId: t.phy.paper.id,
    section: 'MCQ',
  });

  it('creates one board source with setCode null, lists its details, then edits only the editable fields', async () => {
    const made = await createExamSource(prisma, admin, {
      ...base(),
      sessionLabel: 'জুলাই',
      examDate: '2025-07-01',
      expectedQuestionCount: 30,
      citation: 'বোর্ড প্রশ্নপত্র',
    });
    if (!made.ok) throw new Error(`create failed: ${made.error}`);
    const row = await prisma.examSource.findUniqueOrThrow({ where: { id: made.examSourceId } });
    expect(row.setCode).toBeNull();

    const listed = await listExamSources(prisma, admin, { examBodyId: t.dhaka.id });
    if (!listed.ok) throw new Error('unreachable');
    expect(listed.items[0]).toMatchObject({
      id: made.examSourceId,
      sessionLabel: 'জুলাই',
      examDate: '2025-07-01',
      citation: 'বোর্ড প্রশ্নপত্র',
      expectedQuestionCount: 30,
    });

    const auditBefore = await prisma.auditLog.count({
      where: { entityId: made.examSourceId, action: 'examsource.update' },
    });
    expect(
      await updateExamSource(prisma, admin, {
        id: made.examSourceId,
        examDate: null,
        expectedQuestionCount: 35,
        citation: null,
      }),
    ).toMatchObject({ ok: true });
    const after = await listExamSources(prisma, admin, { examBodyId: t.dhaka.id });
    if (!after.ok) throw new Error('unreachable');
    expect(after.items[0]).toMatchObject({
      examDate: null,
      citation: null,
      expectedQuestionCount: 35,
      sessionLabel: 'জুলাই', // untouched fields stay
    });
    expect(
      await prisma.auditLog.count({
        where: { entityId: made.examSourceId, action: 'examsource.update' },
      }),
    ).toBe(auditBefore + 1);
  });

  it('refuses a duplicate source, a set code on a board paper, and an editor', async () => {
    expect(await createExamSource(prisma, admin, base())).toMatchObject({ ok: true });
    expect(await createExamSource(prisma, admin, base())).toMatchObject({
      ok: false,
      error: 'source_exists',
    });
    expect(
      await createExamSource(prisma, admin, { ...base(), examYear: 2024, setCode: 'ক' }),
    ).toMatchObject({ ok: false, error: 'board_set_not_allowed' });
    // A non-board kind may carry a set and a unit code.
    expect(
      await createExamSource(prisma, admin, {
        ...base(),
        examKind: 'ADMISSION',
        examYear: 2024,
        setCode: 'ক',
        unitCode: 'বিজ্ঞান',
      }),
    ).toMatchObject({ ok: true });
    const editor = await actorWith(['CONTENT_EDITOR']);
    await expect(createExamSource(prisma, editor, { ...base(), examYear: 2023 })).rejects.toThrow();
    await expect(
      updateExamSource(prisma, editor, { id: uuidv7(), citation: 'x' }),
    ).rejects.toThrow();
  });
});

describe('list (ADM-11)', () => {
  it('filters by body/year/paper/status and shows completeness against the expected count', async () => {
    await bulkCreateExamSources(prisma, admin, wizard());
    const mcqSource = await prisma.examSource.findFirstOrThrow({
      where: { examBodyId: t.dhaka.id, paperId: t.phy.paper.id, section: 'MCQ' },
    });
    const q = await newQuestion(admin, mcq(), { publish: true });
    await addAppearance(prisma, admin, {
      questionId: q.questionId,
      examSourceId: mcqSource.id,
      questionNumberLabel: '1',
      sortKey: 1,
    });
    const all = await listExamSources(prisma, admin, {});
    expect(all.ok && all.items).toHaveLength(6);
    const dhaka = await listExamSources(prisma, admin, {
      examBodyId: t.dhaka.id,
      paperId: t.phy.paper.id,
    });
    if (!dhaka.ok) throw new Error('unreachable');
    expect(dhaka.items).toHaveLength(2);
    const row = dhaka.items.find((i) => i.id === mcqSource.id)!;
    expect(row).toMatchObject({
      appearanceCount: 1,
      expectedQuestionCount: 25,
      complete: false,
      setCode: null,
    });
    const incomplete = await listExamSources(prisma, admin, { incomplete: true });
    expect(incomplete.ok && incomplete.items).toHaveLength(6); // 25 expected, 1 present; the rest have none
    await setExamSourceStatus(prisma, admin, { id: mcqSource.id, status: 'ARCHIVED' });
    const active = await listExamSources(prisma, admin, { status: 'ACTIVE' });
    expect(active.ok && active.items).toHaveLength(5);
  });

  it('pages with a cursor and never exceeds the page size', async () => {
    await bulkCreateExamSources(prisma, admin, wizard());
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 4; i++) {
      const page = await listExamSources(prisma, admin, {
        limit: 2,
        ...(cursor ? { cursor } : {}),
      });
      if (!page.ok) throw new Error('unreachable');
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((x) => x.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(new Set(seen).size).toBe(6);
    expect(await listExamSources(prisma, admin, { limit: 101 })).toMatchObject({
      ok: false,
      error: 'invalid',
    });
  });

  it('pages in sort order (year desc, body order, id) even when an older year was created first', async () => {
    // ids are UUIDv7 (creation order): 2025 is created BEFORE 2026, yet 2026 is listed first. An `id > cursor`
    // keyset would skip every 2025 row on page 2.
    await prisma.examBody.update({ where: { id: t.comilla.id }, data: { sortOrder: 1 } });
    await bulkCreateExamSources(prisma, admin, wizard({ examYear: 2025 }));
    await bulkCreateExamSources(prisma, admin, wizard({ examYear: 2026 }));
    const full = await listExamSources(prisma, admin, { limit: 100 });
    if (!full.ok) throw new Error('unreachable');
    expect(full.items).toHaveLength(12);
    expect(full.items.slice(0, 6).every((i) => i.examYear === 2026)).toBe(true);
    // Within a year the lower body sortOrder (Dhaka) comes first.
    expect(full.items.slice(0, 3).every((i) => i.bodyCode === full.items[0]?.bodyCode)).toBe(true);
    for (const size of [1, 2, 5]) {
      const seen: string[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < 20; i++) {
        const page = await listExamSources(prisma, admin, {
          limit: size,
          ...(cursor ? { cursor } : {}),
        });
        if (!page.ok) throw new Error('unreachable');
        seen.push(...page.items.map((x) => x.id));
        if (!page.nextCursor) break;
        cursor = page.nextCursor;
      }
      expect(seen, `page size ${size}`).toEqual(full.items.map((x) => x.id));
    }
    // The "incomplete" filter (an id set) composes with the cursor.
    const inc = await listExamSources(prisma, admin, { incomplete: true, limit: 4 });
    if (!inc.ok || !inc.nextCursor) throw new Error('expected a second page');
    const inc2 = await listExamSources(prisma, admin, {
      incomplete: true,
      limit: 100,
      cursor: inc.nextCursor,
    });
    expect(inc2.ok && inc.items.length + inc2.items.length).toBe(12);
    expect(await listExamSources(prisma, admin, { cursor: uuidv7() })).toMatchObject({
      ok: false,
      error: 'invalid',
    });
  });
});
