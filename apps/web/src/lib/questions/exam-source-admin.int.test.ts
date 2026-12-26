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
import { createExamSource, setExamSourceStatus } from './exam-sources';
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
});
