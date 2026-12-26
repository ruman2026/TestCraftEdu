import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests } from '@hsc/db';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { actorWith, adminTree, cq, mcq, newQuestion, type AdminTree } from './admin-test-world';
import { addAppearance } from './appearances';
import {
  listDuplicatePairs,
  recordDuplicatePair,
  resolveDuplicatePair,
  scanNearDuplicates,
} from './duplicates';
import { createExamSource } from './exam-sources';
import { addFamilyMember, createFamily } from './families';
import { addMapping } from './mappings';
import { createStimulusGroup, type QuestionActor } from './service';

// P2-S9a duplicate review queue (PRD J.7, J.5 merge, E.7) against a real PostgreSQL.
const prisma = testPrisma();

let t: AdminTree;
let admin: QuestionActor;
let editor: QuestionActor;

beforeEach(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  t = await adminTree();
  admin = await actorWith(['CONTENT_ADMIN']);
  editor = await actorWith(['CONTENT_EDITOR']);
});
afterAll(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});

const STEM = 'সরল ছন্দিত গতির পর্যায়কাল নির্ণয়ের সূত্রটি কোনটি হবে বলে তুমি মনে করো';
const q = (stem = STEM, publish = true, actor = admin) =>
  newQuestion(actor, mcq({ stem }), { publish });
const map = (id: string, chapterId = t.phy.ch1.id) =>
  addMapping(prisma, admin, { questionId: id, chapterId, source: 'EDITOR' });
async function source(year: number) {
  const r = await createExamSource(prisma, admin, {
    examBodyId: t.dhaka.id,
    examKind: 'HSC_BOARD',
    examYear: year,
    subjectId: t.phy.subject.id,
    paperId: t.phy.paper.id,
    section: 'MCQ',
  });
  if (!r.ok) throw new Error(`source: ${r.error}`);
  return r.examSourceId;
}
const appear = (actor: QuestionActor, questionId: string, examSourceId: string, k: number) =>
  addAppearance(prisma, actor, {
    questionId,
    examSourceId,
    questionNumberLabel: String(k),
    sortKey: k,
  });
async function pair(
  a: { questionId: string },
  b: { questionId: string },
  source: 'IMPORT' | 'SCAN' = 'IMPORT',
) {
  await prisma.$transaction((tx) =>
    recordDuplicatePair(tx, a.questionId, b.questionId, 0.92, source),
  );
  const [x, y] = [a.questionId, b.questionId].sort();
  return prisma.duplicatePair.findFirstOrThrow({ where: { questionAId: x!, questionBId: y! } });
}
const status = async (id: string) =>
  (await prisma.question.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;

describe('filing pairs', () => {
  it('orders the pair, files it once, and never revives a dismissed pair', async () => {
    const a = await q();
    const b = await q();
    const p1 = await pair(b, a);
    expect(p1.questionAId < p1.questionBId).toBe(true);
    expect(Number(p1.similarity)).toBeCloseTo(0.92, 2);
    expect(
      await prisma.$transaction((tx) =>
        recordDuplicatePair(tx, a.questionId, b.questionId, 0.99, 'SCAN'),
      ),
    ).toBe(false);
    expect(await prisma.duplicatePair.count()).toBe(1);
    await resolveDuplicatePair(prisma, editor, { decision: 'DISMISS', pairId: p1.id });
    expect(
      await prisma.$transaction((tx) =>
        recordDuplicatePair(tx, b.questionId, a.questionId, 0.99, 'SCAN'),
      ),
    ).toBe(false);
    expect((await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p1.id } })).status).toBe(
      'DISMISSED',
    );
  });

  it('a question is never paired with itself', async () => {
    const a = await q();
    expect(
      await prisma.$transaction((tx) =>
        recordDuplicatePair(tx, a.questionId, a.questionId, 1, 'SCAN'),
      ),
    ).toBe(false);
  });
});

describe('weekly scan (J.7)', () => {
  it('files same-subject near duplicates only, is idempotent and skips dismissed pairs', async () => {
    const a = await q();
    const b = await q(STEM + ' ?');
    const other = await q('একেবারে ভিন্ন একটি প্রশ্ন যা অন্য কিছু নিয়ে আলোচনা করে এবং ছোট নয়');
    const chem = await q();
    for (const x of [a, b, other]) await map(x.questionId, t.phy.ch1.id);
    await map(chem.questionId, t.che.ch1.id);
    const r1 = await scanNearDuplicates(prisma, { sinceDays: 7 });
    expect(r1.filed).toBe(1);
    const pairs = await prisma.duplicatePair.findMany();
    expect(pairs).toHaveLength(1);
    expect([pairs[0]!.questionAId, pairs[0]!.questionBId].sort()).toEqual(
      [a.questionId, b.questionId].sort(),
    );
    expect(pairs[0]).toMatchObject({ source: 'SCAN', status: 'OPEN' });
    expect((await scanNearDuplicates(prisma, { sinceDays: 7 })).filed).toBe(0);
    await resolveDuplicatePair(prisma, admin, { decision: 'DISMISS', pairId: pairs[0]!.id });
    expect((await scanNearDuplicates(prisma, { sinceDays: 7 })).filed).toBe(0);
    expect(await prisma.duplicatePair.count()).toBe(1);
  });

  it('ignores archived questions', async () => {
    const a = await q();
    const b = await q();
    await map(a.questionId);
    await map(b.questionId);
    await prisma.question.update({ where: { id: b.questionId }, data: { status: 'ARCHIVED' } });
    expect((await scanNearDuplicates(prisma, { sinceDays: 7 })).filed).toBe(0);
  });
});

describe('queue (ADM-12)', () => {
  it('lists open pairs side by side with word diffs, mapping and appearance summaries', async () => {
    const a = await q(STEM);
    const b = await q(STEM.replace('নির্ণয়ের', 'নির্ধারণের'));
    await map(a.questionId);
    await appear(admin, a.questionId, await source(2025), 3);
    await pair(a, b);
    const page = await listDuplicatePairs(prisma, editor);
    expect(page.openCount).toBe(1);
    expect(page.items).toHaveLength(1);
    const it = page.items[0]!;
    expect(it.mergeBlocked).toBe('none');
    const sideOf = (c: string) => [it.a, it.b].find((s) => s.publicCode === c)!;
    const sa = sideOf(a.publicCode);
    expect(sa.chapters).toHaveLength(1);
    expect(sa.appearances).toHaveLength(1);
    const stem = sa.fields.find((f) => f.label === 'stem')!;
    expect(stem.segs.some((s) => s.changed)).toBe(true);
    expect(stem.segs.map((s) => s.text).join('')).toContain('নির্ণয়ের');
  });

  it('hides a pair whose question is archived, and a pair outside the editor’s subjects', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const [a, b, c, d] = [await q(), await q(), await q(), await q()];
    await map(a.questionId, t.phy.ch1.id);
    await map(b.questionId, t.che.ch1.id);
    await map(c.questionId, t.che.ch1.id);
    await map(d.questionId, t.che.ch2.id);
    await pair(a, b); // one side physics: not for a Chemistry-only editor
    const ok = await pair(c, d);
    expect((await listDuplicatePairs(prisma, admin)).items).toHaveLength(2);
    const scoped = await listDuplicatePairs(prisma, chemEditor);
    expect(scoped.items.map((i) => i.id)).toEqual([ok.id]);
    await prisma.question.update({ where: { id: d.questionId }, data: { status: 'ARCHIVED' } });
    expect((await listDuplicatePairs(prisma, admin)).items.map((i) => i.id)).not.toContain(ok.id);
  });

  it('the payments Admin and students cannot open the queue (default deny)', async () => {
    for (const roles of [['ADMIN'], ['STUDENT']] as const)
      await expect(listDuplicatePairs(prisma, await actorWith([...roles]))).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
  });

  it('a Chemistry-only editor cannot resolve a pair that touches Physics', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const [a, b] = [await q(), await q()];
    await map(a.questionId, t.phy.ch1.id);
    await map(b.questionId, t.che.ch1.id);
    const p = await pair(a, b);
    await expect(
      resolveDuplicatePair(prisma, chemEditor, { decision: 'DISMISS', pairId: p.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
      'OPEN',
    );
  });
});

describe('Different (dismiss)', () => {
  it('records the decision and the audit row; a second decision is refused', async () => {
    const [a, b] = [await q(), await q()];
    const p = await pair(a, b);
    expect(
      await resolveDuplicatePair(prisma, editor, { decision: 'DISMISS', pairId: p.id }),
    ).toMatchObject({
      ok: true,
      decision: 'DISMISS',
      publicChanged: false,
    });
    const row = await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p.id } });
    expect(row).toMatchObject({ status: 'DISMISSED', resolvedById: editor.user.id });
    expect(row.resolvedAt).not.toBeNull();
    expect(
      await prisma.auditLog.count({ where: { action: 'duplicate.dismiss', entityId: p.id } }),
    ).toBe(1);
    expect(
      await resolveDuplicatePair(prisma, editor, { decision: 'DISMISS', pairId: p.id }),
    ).toMatchObject({
      ok: false,
      error: 'not_open',
    });
    // both questions are untouched
    expect(await status(a.questionId)).toBe('PUBLISHED');
    expect(await status(b.questionId)).toBe('PUBLISHED');
  });
});

describe('Variant (family)', () => {
  it('creates a family holding both questions and resolves the pair', async () => {
    const [a, b] = [await q(), await q()];
    const p = await pair(a, b);
    const r = await resolveDuplicatePair(prisma, editor, {
      decision: 'VARIANT',
      pairId: p.id,
      variantType: 'REWORDED',
    });
    expect(r).toMatchObject({ ok: true, decision: 'VARIANT' });
    const members = await prisma.familyMember.findMany({
      where: { questionId: { in: [a.questionId, b.questionId] } },
    });
    expect(members).toHaveLength(2);
    expect(new Set(members.map((m) => m.familyId)).size).toBe(1);
    expect((await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
      'VARIANT',
    );
    const fam = await prisma.questionFamily.findUniqueOrThrow({
      where: { id: members[0]!.familyId },
    });
    expect(fam.representativeQuestionId).not.toBeNull();
  });

  it('joins the existing family of one side, and refuses two different families without changing anything', async () => {
    const [a, b, c] = [await q(), await q(), await q()];
    const f1 = await createFamily(prisma, admin, {});
    const f2 = await createFamily(prisma, admin, {});
    if (!f1.ok || !f2.ok) throw new Error('family');
    await addFamilyMember(prisma, admin, {
      familyId: f1.familyId,
      questionId: a.questionId,
      variantType: 'REWORDED',
    });
    const p1 = await pair(a, b);
    expect(
      await resolveDuplicatePair(prisma, admin, {
        decision: 'VARIANT',
        pairId: p1.id,
        variantType: 'NUMBERS_CHANGED',
      }),
    ).toMatchObject({ ok: true });
    expect(
      (await prisma.familyMember.findUniqueOrThrow({ where: { questionId: b.questionId } }))
        .familyId,
    ).toBe(f1.familyId);
    await addFamilyMember(prisma, admin, {
      familyId: f2.familyId,
      questionId: c.questionId,
      variantType: 'REWORDED',
    });
    const p2 = await pair(b, c);
    expect(
      await resolveDuplicatePair(prisma, admin, {
        decision: 'VARIANT',
        pairId: p2.id,
        variantType: 'REWORDED',
      }),
    ).toMatchObject({ ok: false, error: 'different_families' });
    expect((await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p2.id } })).status).toBe(
      'OPEN',
    );
  });
});

describe('Same printed question (merge)', () => {
  it('only the Content Admin tier may merge', async () => {
    const [a, b] = [await q(), await q()];
    const p = await pair(a, b);
    await expect(
      resolveDuplicatePair(prisma, editor, { decision: 'MERGE', pairId: p.id, keep: 'A' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
      'OPEN',
    );
  });

  it('keeps one question, moves appearances and mappings, archives the other, refreshes both search rows and audits both', async () => {
    const [x, y] = [await q(), await q()];
    const [s2025, s2024, s2023] = [await source(2025), await source(2024), await source(2023)];
    // x (survivor candidate) appears in 2025 and 2023; y appears in 2025 (same source: dropped) and 2024 (moved).
    await appear(admin, x.questionId, s2025, 4);
    await appear(admin, x.questionId, s2023, 9);
    await appear(admin, y.questionId, s2025, 7);
    await appear(admin, y.questionId, s2024, 2);
    await map(x.questionId, t.phy.ch1.id);
    await map(y.questionId, t.phy.ch2.id);
    const p = await pair(x, y);
    const keep = p.questionAId === x.questionId ? 'A' : 'B';
    const r = await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p.id, keep });
    expect(r).toMatchObject({
      ok: true,
      decision: 'MERGE',
      survivorCode: x.publicCode,
      loserCode: y.publicCode,
      appearancesMoved: 1,
      appearancesDropped: 1,
      mappingsAdded: 1,
    });
    expect(await status(y.questionId)).toBe('ARCHIVED');
    expect(await status(x.questionId)).toBe('PUBLISHED');
    const apps = await prisma.questionAppearance.findMany({ where: { questionId: x.questionId } });
    expect(apps.map((a) => a.examSourceId).sort()).toEqual([s2025, s2024, s2023].sort());
    expect(await prisma.questionAppearance.count({ where: { questionId: y.questionId } })).toBe(0);
    // the moved appearance prints a version of the SURVIVOR (trigger: printedVersion belongs to the question)
    const versions = new Set(
      (
        await prisma.questionVersion.findMany({
          where: { questionId: x.questionId },
          select: { id: true },
        })
      ).map((v) => v.id),
    );
    for (const a of apps) expect(versions.has(a.printedVersionId)).toBe(true);
    const maps = await prisma.questionAcademicMapping.findMany({
      where: { questionId: x.questionId },
    });
    expect(maps.map((m) => m.chapterId).sort()).toEqual([t.phy.ch1.id, t.phy.ch2.id].sort());
    expect(maps.filter((m) => m.isPrimary)).toHaveLength(1);
    // search rows follow in the same transaction
    const sy = await prisma.questionSearch.findUniqueOrThrow({
      where: { questionId: y.questionId },
    });
    expect(sy.isPublic).toBe(false);
    const sx = await prisma.questionSearch.findUniqueOrThrow({
      where: { questionId: x.questionId },
    });
    expect(sx.years.sort()).toEqual([2023, 2024, 2025]);
    expect(sx.chapterIds.sort()).toEqual([t.phy.ch1.id, t.phy.ch2.id].sort());
    expect(
      await prisma.auditLog.count({
        where: { action: 'question.merge.into', entityId: x.questionId },
      }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { action: 'question.merge.away', entityId: y.questionId },
      }),
    ).toBe(1);
    const row = await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p.id } });
    expect(row).toMatchObject({ status: 'MERGED', resolvedById: admin.user.id });
    // history is never deleted: the archived question keeps its versions
    expect(await prisma.questionVersion.count({ where: { questionId: y.questionId } })).toBe(1);
  });

  it('lets the reviewer pick the survivor, and a DRAFT loser can be merged away too', async () => {
    const x = await q(STEM, false);
    const y = await q(STEM, true);
    const p = await pair(x, y);
    const keepY = p.questionAId === y.questionId ? 'A' : 'B';
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p.id, keep: keepY }),
    ).toMatchObject({
      ok: true,
      survivorCode: y.publicCode,
      loserCode: x.publicCode,
    });
    expect(await status(x.questionId)).toBe('ARCHIVED');
    expect(await status(y.questionId)).toBe('PUBLISHED');
  });

  it('family: the loser leaves (representative reassigned first) and the survivor takes its place', async () => {
    const [x, y, z] = [await q(), await q(), await q()];
    const f = await createFamily(prisma, admin, {});
    if (!f.ok) throw new Error('family');
    await addFamilyMember(prisma, admin, {
      familyId: f.familyId,
      questionId: y.questionId,
      variantType: 'REWORDED',
    });
    await addFamilyMember(prisma, admin, {
      familyId: f.familyId,
      questionId: z.questionId,
      variantType: 'REWORDED',
    });
    await prisma.questionFamily.update({
      where: { id: f.familyId },
      data: { representativeQuestionId: y.questionId },
    });
    const p = await pair(x, y);
    const keep = p.questionAId === x.questionId ? 'A' : 'B';
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p.id, keep }),
    ).toMatchObject({ ok: true });
    expect(await prisma.familyMember.count({ where: { questionId: y.questionId } })).toBe(0);
    const fam = await prisma.questionFamily.findUniqueOrThrow({ where: { id: f.familyId } });
    expect(fam.representativeQuestionId).not.toBe(y.questionId);
    expect(fam.representativeQuestionId).not.toBeNull();
    expect(
      (await prisma.familyMember.findUniqueOrThrow({ where: { questionId: x.questionId } }))
        .familyId,
    ).toBe(f.familyId);
  });

  it('family: the loser being alone in its family leaves it empty without violating the representative rule', async () => {
    const [x, y] = [await q(), await q()];
    const f = await createFamily(prisma, admin, {});
    if (!f.ok) throw new Error('family');
    await addFamilyMember(prisma, admin, {
      familyId: f.familyId,
      questionId: y.questionId,
      variantType: 'REWORDED',
    });
    const p = await pair(x, y);
    const keep = p.questionAId === x.questionId ? 'A' : 'B';
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p.id, keep }),
    ).toMatchObject({ ok: true });
    expect(await prisma.familyMember.findMany({ where: { familyId: f.familyId } })).toHaveLength(1);
  });

  it('is refused (and rolled back) when the loser is used by an exam paper or an attempt: link as a variant instead', async () => {
    const [x, y] = [await q(), await q()];
    const owner = await makeUser(prisma, { roles: ['STUDENT'] });
    const exam = await prisma.exam.create({
      data: {
        id: uuidv7(),
        kind: 'MODEL_TEST',
        title: 'm',
        ownerType: 'PLATFORM',
        createdById: owner.id,
        durationSeconds: 600,
        status: 'DRAFT',
      },
    });
    await prisma.examQuestion.create({
      data: {
        id: uuidv7(),
        examId: exam.id,
        position: 1,
        questionId: y.questionId,
        questionVersionId: y.versionId,
        marks: '1',
        negativeMarks: '0',
      },
    });
    const s = await source(2025);
    await appear(admin, y.questionId, s, 1);
    const p = await pair(x, y);
    const keepX = p.questionAId === x.questionId ? 'A' : 'B';
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p.id, keep: keepX }),
    ).toMatchObject({
      ok: false,
      error: 'has_exam_references',
      references: 1,
    });
    expect(await status(y.questionId)).toBe('PUBLISHED');
    expect(await prisma.questionAppearance.count({ where: { questionId: y.questionId } })).toBe(1); // rolled back
    expect((await prisma.duplicatePair.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
      'OPEN',
    );
    // the other direction is fine: x has no references
    const keepY = keepX === 'A' ? 'B' : 'A';
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p.id, keep: keepY }),
    ).toMatchObject({ ok: true });
  });

  it('refuses different types and passage members', async () => {
    const m = await q();
    const c = await newQuestion(admin, cq(), { publish: true });
    const p1 = await pair(m, c);
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p1.id, keep: 'A' }),
    ).toMatchObject({
      ok: false,
      error: 'type_mismatch',
    });
    const g = await createStimulusGroup(prisma, admin, { body: 'উদ্দীপক অনুচ্ছেদ' });
    if (!g.ok) throw new Error('group');
    const a = await newQuestion(admin, mcq({ stem: 'উদ্দীপক সংক্রান্ত প্রশ্ন' }), {
      stimulus: { groupId: g.stimulusGroupId, order: 1 },
      publish: true,
    });
    const b = await q();
    const p2 = await pair(a, b);
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p2.id, keep: 'A' }),
    ).toMatchObject({
      ok: false,
      error: 'stimulus_member',
    });
  });

  it('open mistake reports and bookmarks on the merged-away question stay with it (documented deviation)', async () => {
    const [x, y] = [await q(), await q()];
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    const rep = await prisma.mistakeReport.create({
      data: {
        id: uuidv7(),
        questionId: y.questionId,
        questionVersionId: y.versionId,
        userId: student.id,
        category: 'TYPO',
      },
    });
    const p = await pair(x, y);
    const keep = p.questionAId === x.questionId ? 'A' : 'B';
    await resolveDuplicatePair(prisma, admin, { decision: 'MERGE', pairId: p.id, keep });
    expect(await prisma.mistakeReport.findUniqueOrThrow({ where: { id: rep.id } })).toMatchObject({
      questionId: y.questionId,
      status: 'OPEN',
    });
  });
});

describe('input validation', () => {
  it('rejects unknown decisions and fields', async () => {
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'DELETE', pairId: uuidv7() }),
    ).toMatchObject({
      ok: false,
      error: 'invalid',
    });
    expect(
      await resolveDuplicatePair(prisma, admin, {
        decision: 'DISMISS',
        pairId: uuidv7(),
        extra: 1,
      }),
    ).toMatchObject({ ok: false, error: 'invalid' });
    expect(
      await resolveDuplicatePair(prisma, admin, { decision: 'DISMISS', pairId: uuidv7() }),
    ).toMatchObject({
      ok: false,
      error: 'not_found',
    });
  });
});
