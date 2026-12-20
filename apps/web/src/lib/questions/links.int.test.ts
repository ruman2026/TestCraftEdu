import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests, type Role } from '@hsc/db';
import type { McqContent } from '@hsc/content-format';
import { loadAcademicTree } from '@/lib/academic/loaders';
import { examBodyImpact, nodeImpact } from '@/lib/academic/service';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import {
  addAppearance,
  removeAppearance,
  reorderAppearances,
  updateAppearance,
} from './appearances';
import { createExamSource, setExamSourceStatus, updateExamSource } from './exam-sources';
import {
  addFamilyMember,
  archiveFamily,
  createFamily,
  moveFamilyMember,
  removeFamilyMember,
  setRepresentative,
} from './families';
import {
  addMapping,
  listNeedsChapter,
  removeMapping,
  replaceMappings,
  setPrimaryMapping,
} from './mappings';
import { refreshQuestionSearch } from './search';
import {
  createQuestion,
  createStimulusGroup,
  createVersion,
  editPassage,
  publishVersion,
  transitionQuestion,
  type QuestionActor,
} from './service';

// P1-S5 write paths against a real PostgreSQL: B.1 criteria 3-5, N.4.1 fixes #9/#10, search maintenance,
// Content Editor scoping and the archive-impact counts.
const prisma = testPrisma();
const names = (n: string) => ({ nameBn: `বাংলা ${n}`, nameEn: n });

const mcq = (stem = 'সরল ছন্দিত গতির পর্যায়কাল কোনটি?'): McqContent => ({
  type: 'MCQ',
  language: 'BN',
  stem,
  mcqFormat: 'STANDARD',
  difficulty: 'EASY',
  options: [{ text: 'ক) $T$' }, { text: 'খ) $2T$' }, { text: 'গ) $T/2$' }, { text: 'ঘ) $4T$' }],
  correctOption: 1,
  explanation: { tier: 1, concept: 'পর্যায়কাল হলো এক দোলনের সময়।', origin: 'HUMAN' },
});

async function actorWith(roles: Role[], subjectIds: string[] = []): Promise<QuestionActor> {
  const user = await makeUser(prisma, { roles });
  return { user: { ...user, editorSubjectIds: subjectIds }, ipHash: null };
}

async function tree() {
  const level = await prisma.level.create({
    data: { id: uuidv7(), code: 'HSC', slug: 'hsc', ...names('HSC') },
  });
  const cv = await prisma.curriculumVersion.create({
    data: {
      id: uuidv7(),
      levelId: level.id,
      code: 'NCTB_2013',
      effectiveFromYear: 2013,
      ...names('C'),
    },
  });
  const mk = async (code: string, slug: string) => {
    const subject = await prisma.subject.create({
      data: { id: uuidv7(), curriculumVersionId: cv.id, code, slug, ...names(code) },
    });
    const paper = await prisma.paper.create({
      data: { id: uuidv7(), subjectId: subject.id, paperNo: 1, slug: 'p1', ...names('P1') },
    });
    const ch1 = await prisma.chapter.create({
      data: { id: uuidv7(), paperId: paper.id, chapterNo: 1, slug: 'c1', ...names('C1') },
    });
    const ch2 = await prisma.chapter.create({
      data: { id: uuidv7(), paperId: paper.id, chapterNo: 2, slug: 'c2', ...names('C2') },
    });
    const topic = await prisma.topic.create({
      data: { id: uuidv7(), chapterId: ch1.id, slug: 't1', ...names('T1') },
    });
    return { subject, paper, ch1, ch2, topic };
  };
  const phy = await mk('PHY', 'physics');
  const che = await mk('CHE', 'chemistry');
  const dhaka = await prisma.examBody.create({
    data: { id: uuidv7(), type: 'EDUCATION_BOARD', code: 'DHA', slug: 'dhaka', ...names('Dhaka') },
  });
  const comilla = await prisma.examBody.create({
    data: {
      id: uuidv7(),
      type: 'EDUCATION_BOARD',
      code: 'COM',
      slug: 'comilla',
      ...names('Comilla'),
    },
  });
  const variant = await prisma.syllabusVariant.create({
    data: {
      id: uuidv7(),
      curriculumVersionId: cv.id,
      code: 'SHORT_2022',
      appliesToExamYears: [2022],
      ...names('S'),
    },
  });
  return { level, cv, phy, che, dhaka, comilla, variant };
}
type Tree = Awaited<ReturnType<typeof tree>>;

let admin: QuestionActor;
let editor: QuestionActor;
let t: Tree;

beforeEach(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  t = await tree();
  admin = await actorWith(['CONTENT_ADMIN']);
  editor = await actorWith(['CONTENT_EDITOR']);
});
afterAll(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});

async function newQ(actor = admin, publish = true) {
  const r = await createQuestion(prisma, actor, { content: mcq(), publish });
  if (!r.ok) throw new Error(`create failed: ${r.error}`);
  return r;
}
async function src(over: Record<string, unknown> = {}) {
  const r = await createExamSource(prisma, admin, {
    examBodyId: t.dhaka.id,
    examKind: 'HSC_BOARD',
    examYear: 2025,
    subjectId: t.phy.subject.id,
    paperId: t.phy.paper.id,
    section: 'MCQ',
    ...over,
  });
  if (!r.ok) throw new Error(`source failed: ${r.error}`);
  return r.examSourceId;
}
const row = (id: string) => prisma.questionSearch.findUniqueOrThrow({ where: { questionId: id } });
const audits = (actor: QuestionActor, action: string) =>
  prisma.auditLog.count({ where: { actorId: actor.user.id, action } });
const appear = (
  actor: QuestionActor,
  questionId: string,
  examSourceId: string,
  k: number,
  extra: Record<string, unknown> = {},
) =>
  addAppearance(prisma, actor, {
    questionId,
    examSourceId,
    questionNumberLabel: String(k),
    sortKey: k,
    ...extra,
  });

describe('mappings (B.1 criterion 3)', () => {
  it('two chapters, none, the first is primary, and the "Needs chapter" list shows only unmapped', async () => {
    const a = await newQ();
    const b = await newQ();
    const m1 = await addMapping(prisma, editor, {
      questionId: a.questionId,
      chapterId: t.phy.ch1.id,
    });
    const m2 = await addMapping(prisma, editor, {
      questionId: a.questionId,
      chapterId: t.phy.ch2.id,
    });
    expect(m1.ok && m2.ok).toBe(true);
    const rows = await prisma.questionAcademicMapping.findMany({
      where: { questionId: a.questionId },
    });
    expect(rows.filter((r) => r.isPrimary)).toHaveLength(1);
    expect(rows.find((r) => r.isPrimary)?.chapterId).toBe(t.phy.ch1.id);
    const list = await listNeedsChapter(prisma, editor);
    expect(list.items.map((i) => i.id)).toEqual([b.questionId]);
    expect(await audits(editor, 'question.mapping.add')).toBe(2);
    expect((await row(a.questionId)).chapterIds.sort()).toEqual(
      [t.phy.ch1.id, t.phy.ch2.id].sort(),
    );
    expect((await row(b.questionId)).chapterIds).toEqual([]);
  });

  it('paginates the Needs chapter list with a cursor', async () => {
    for (let i = 0; i < 3; i++) await newQ();
    const p1 = await listNeedsChapter(prisma, editor, { limit: 2 });
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).not.toBeNull();
    const p2 = await listNeedsChapter(prisma, editor, { limit: 2, cursor: p1.nextCursor });
    expect(p2.items).toHaveLength(1);
    expect(p2.nextCursor).toBeNull();
  });

  it('rejects duplicates, archived chapters, mismatched topics and malformed input', async () => {
    const a = await newQ();
    await addMapping(prisma, editor, { questionId: a.questionId, chapterId: t.phy.ch1.id });
    expect(
      await addMapping(prisma, editor, { questionId: a.questionId, chapterId: t.phy.ch1.id }),
    ).toMatchObject({ error: 'mapping_exists' });
    await prisma.chapter.update({ where: { id: t.phy.ch2.id }, data: { status: 'ARCHIVED' } });
    expect(
      await addMapping(prisma, editor, { questionId: a.questionId, chapterId: t.phy.ch2.id }),
    ).toMatchObject({ error: 'chapter_archived' });
    expect(
      await addMapping(prisma, editor, {
        questionId: a.questionId,
        chapterId: t.che.ch1.id,
        topicId: t.phy.topic.id,
      }),
    ).toMatchObject({ error: 'topic_mismatch' });
    expect(
      await addMapping(prisma, editor, { questionId: 'nope', chapterId: t.phy.ch1.id }),
    ).toMatchObject({ error: 'invalid' });
    expect(
      await addMapping(prisma, editor, {
        questionId: a.questionId,
        chapterId: t.phy.ch1.id,
        extra: 1,
      }),
    ).toMatchObject({ error: 'invalid' });
  });

  it('keeps exactly one primary: removing the primary promotes the oldest; setPrimary moves it', async () => {
    const a = await newQ();
    const m1 = await addMapping(prisma, editor, {
      questionId: a.questionId,
      chapterId: t.phy.ch1.id,
    });
    const m2 = await addMapping(prisma, editor, {
      questionId: a.questionId,
      chapterId: t.phy.ch2.id,
    });
    if (!m1.ok || !m2.ok) throw new Error('setup');
    await setPrimaryMapping(prisma, editor, { questionId: a.questionId, mappingId: m2.mappingId });
    const primary = () =>
      prisma.questionAcademicMapping.findMany({
        where: { questionId: a.questionId, isPrimary: true },
      });
    expect((await primary()).map((r) => r.id)).toEqual([m2.mappingId]);
    await removeMapping(prisma, editor, { questionId: a.questionId, mappingId: m2.mappingId });
    expect((await primary()).map((r) => r.id)).toEqual([m1.mappingId]);
    await removeMapping(prisma, editor, { questionId: a.questionId, mappingId: m1.mappingId });
    expect(await primary()).toHaveLength(0);
    expect(
      await removeMapping(prisma, editor, { questionId: a.questionId, mappingId: m1.mappingId }),
    ).toMatchObject({ error: 'mapping_not_found' });
  });

  it('replaceMappings applies the difference and honours the requested primary', async () => {
    const a = await newQ();
    await addMapping(prisma, editor, { questionId: a.questionId, chapterId: t.phy.ch1.id });
    const r = await replaceMappings(prisma, editor, {
      questionId: a.questionId,
      mappings: [
        { chapterId: t.phy.ch1.id },
        { chapterId: t.phy.ch2.id, isPrimary: true },
        { chapterId: t.phy.ch1.id, topicId: t.phy.topic.id },
      ],
    });
    expect(r).toMatchObject({ ok: true, added: 2, removed: 0 });
    const rows = await prisma.questionAcademicMapping.findMany({
      where: { questionId: a.questionId },
    });
    expect(rows).toHaveLength(3);
    expect(rows.filter((x) => x.isPrimary).map((x) => x.chapterId)).toEqual([t.phy.ch2.id]);
    expect((await row(a.questionId)).topicIds).toEqual([t.phy.topic.id]);
    expect(
      await replaceMappings(prisma, editor, { questionId: a.questionId, mappings: [] }),
    ).toMatchObject({ removed: 3 });
    expect(
      await prisma.questionAcademicMapping.count({ where: { questionId: a.questionId } }),
    ).toBe(0);
  });
});

describe('appearances (B.1 criterion 4)', () => {
  it('lists three appearances across two boards and two years; the same twice is rejected', async () => {
    const a = await newQ();
    const s1 = await src({ examYear: 2024 });
    const s2 = await src({ examYear: 2025 });
    const s3 = await src({ examYear: 2025, examBodyId: t.comilla.id });
    for (const [s, k] of [
      [s1, 5],
      [s2, 7],
      [s3, 9],
    ] as const)
      expect(await appear(editor, a.questionId, s, k)).toMatchObject({ ok: true });
    expect(await prisma.questionAppearance.count({ where: { questionId: a.questionId } })).toBe(3);
    expect(await appear(editor, a.questionId, s1, 6)).toMatchObject({
      error: 'appearance_exists',
    });
    const r = await row(a.questionId);
    expect(r.years).toEqual([2024, 2025]);
    expect(r.latestYear).toBe(2025);
    expect(r.examBodyIds.sort()).toEqual([t.dhaka.id, t.comilla.id].sort());
  });

  it('rejects an archived source, a taken sort key, the wrong version and a section mismatch', async () => {
    const a = await newQ();
    const b = await newQ();
    const s = await src();
    await appear(editor, a.questionId, s, 1);
    expect(await appear(editor, b.questionId, s, 1)).toMatchObject({ error: 'sort_key_taken' });
    expect(
      await appear(editor, b.questionId, s, 2, { printedVersionId: a.versionId }),
    ).toMatchObject({ error: 'version_mismatch' });
    const cqSource = await src({ section: 'CQ', examYear: 2020 });
    expect(await appear(editor, b.questionId, cqSource, 3)).toMatchObject({
      error: 'section_mismatch',
    });
    await setExamSourceStatus(prisma, admin, { id: s, status: 'ARCHIVED' });
    expect(await appear(editor, b.questionId, s, 9)).toMatchObject({ error: 'source_archived' });
  });

  it('updates, removes and reorders (a swap is legal)', async () => {
    const a = await newQ();
    const b = await newQ();
    const s = await src();
    const ra = await appear(editor, a.questionId, s, 1);
    const rb = await appear(editor, b.questionId, s, 2);
    if (!ra.ok || !rb.ok) throw new Error('setup');
    expect(
      await reorderAppearances(prisma, editor, {
        examSourceId: s,
        appearanceIds: [rb.appearanceId, ra.appearanceId],
      }),
    ).toMatchObject({ ok: true });
    const keys = await prisma.questionAppearance.findMany({
      where: { examSourceId: s },
      orderBy: { sortKey: 'asc' },
    });
    expect(keys.map((k) => k.id)).toEqual([rb.appearanceId, ra.appearanceId]);
    expect(
      await reorderAppearances(prisma, editor, {
        examSourceId: s,
        appearanceIds: [ra.appearanceId],
      }),
    ).toMatchObject({ error: 'invalid' });
    await updateAppearance(prisma, editor, {
      appearanceId: ra.appearanceId,
      marks: 1,
      verificationStatus: 'VERIFIED',
    });
    expect(
      (await prisma.questionAppearance.findUniqueOrThrow({ where: { id: ra.appearanceId } }))
        .verificationStatus,
    ).toBe('VERIFIED');
    await removeAppearance(prisma, editor, { appearanceId: ra.appearanceId });
    expect(await prisma.questionAppearance.count({ where: { examSourceId: s } })).toBe(1);
    expect((await row(a.questionId)).years).toEqual([]);
  });
});

describe('exam sources (fix #9)', () => {
  const base = () => ({
    examBodyId: t.dhaka.id,
    examKind: 'HSC_BOARD',
    examYear: 2025,
    subjectId: t.phy.subject.id,
    paperId: t.phy.paper.id,
    section: 'MCQ',
  });

  it('derives level and curriculum, rejects a board set with BOARD_SET_NOT_ALLOWED and a second board source', async () => {
    const id = await src();
    const s = await prisma.examSource.findUniqueOrThrow({ where: { id } });
    expect(s.levelId).toBe(t.level.id);
    expect(s.curriculumVersionId).toBe(t.cv.id);
    expect(await createExamSource(prisma, admin, { ...base(), setCode: 'KA' })).toMatchObject({
      error: 'board_set_not_allowed',
      issues: [{ path: 'setCode' }],
    });
    expect(await createExamSource(prisma, admin, base())).toMatchObject({ error: 'source_exists' });
    expect(
      await createExamSource(prisma, admin, { ...base(), examKind: 'TEST_EXAM', setCode: 'KA' }),
    ).toMatchObject({ ok: true });
    expect(await createExamSource(prisma, admin, { ...base(), examYear: 1899 })).toMatchObject({
      error: 'invalid',
    });
    expect(await createExamSource(prisma, admin, { ...base(), examYear: 2101 })).toMatchObject({
      error: 'invalid',
    });
  });

  it('short syllabus: the variant flows into the search row and the helper filters chapters and papers', async () => {
    const a = await newQ();
    const s = await src({ syllabusVariantId: t.variant.id, examYear: 2022 });
    await appear(editor, a.questionId, s, 1);
    expect((await row(a.questionId)).syllabusVariantIds).toEqual([t.variant.id]);
    await updateExamSource(prisma, admin, { id: s, syllabusVariantId: null });
    expect((await row(a.questionId)).syllabusVariantIds).toEqual([]);
    await updateExamSource(prisma, admin, { id: s, syllabusVariantId: t.variant.id });
    await prisma.syllabusVariantItem.create({
      data: { id: uuidv7(), variantId: t.variant.id, chapterId: t.phy.ch1.id },
    });
    const included = await prisma.chapter.findMany({
      where: { variantItems: { some: { variantId: t.variant.id } } },
      select: { id: true },
    });
    expect(included.map((c) => c.id)).toEqual([t.phy.ch1.id]);
    const papers = await prisma.examSource.findMany({
      where: { syllabusVariantId: t.variant.id },
      select: { id: true },
    });
    expect(papers.map((p) => p.id)).toEqual([s]);
  });

  it('only Content Admin may create, update or archive sources; editors and students are forbidden', async () => {
    const student = await actorWith(['STUDENT']);
    for (const who of [editor, student]) {
      await expect(createExamSource(prisma, who, base())).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(
        setExamSourceStatus(prisma, who, { id: uuidv7(), status: 'ARCHIVED' }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(await prisma.examSource.count()).toBe(0);
  });
});

describe('search row maintenance (fix #10; PRD D.3.7)', () => {
  it('subjectIds are mapped subjects UNION active source subjects; chapterIds stay mapping-only', async () => {
    const a = await newQ();
    const s = await src(); // physics
    await appear(editor, a.questionId, s, 1);
    let r = await row(a.questionId);
    expect(r.subjectIds).toEqual([t.phy.subject.id]); // unmapped board question is found by subject
    expect(r.chapterIds).toEqual([]); // ...but is in no chapter list
    await addMapping(prisma, editor, { questionId: a.questionId, chapterId: t.che.ch1.id });
    r = await row(a.questionId);
    expect(r.subjectIds.sort()).toEqual([t.phy.subject.id, t.che.subject.id].sort());
    expect(r.chapterIds).toEqual([t.che.ch1.id]);
  });

  it('archiving a source drops it from the arrays and restoring brings it back, in the same transaction', async () => {
    const a = await newQ();
    const b = await newQ();
    const s = await src();
    await appear(editor, a.questionId, s, 1);
    await appear(editor, b.questionId, s, 2);
    expect(await setExamSourceStatus(prisma, admin, { id: s, status: 'ARCHIVED' })).toMatchObject({
      refreshed: 2,
    });
    for (const q of [a, b]) {
      const r = await row(q.questionId);
      expect([r.years, r.examBodyIds, r.subjectIds]).toEqual([[], [], []]);
      expect(r.latestYear).toBeNull();
    }
    await setExamSourceStatus(prisma, admin, { id: s, status: 'ACTIVE' });
    expect((await row(a.questionId)).years).toEqual([2025]);
  });

  it('every write kind refreshes the row; a corrupted row is repaired; a second run changes nothing', async () => {
    const a = await newQ();
    const s = await src();
    const fam = await createFamily(prisma, editor, {});
    if (!fam.ok) throw new Error('setup');
    await addMapping(prisma, editor, { questionId: a.questionId, chapterId: t.phy.ch1.id });
    expect((await row(a.questionId)).chapterIds).toEqual([t.phy.ch1.id]);
    await appear(editor, a.questionId, s, 1);
    expect((await row(a.questionId)).years).toEqual([2025]);
    await addFamilyMember(prisma, editor, {
      familyId: fam.familyId,
      questionId: a.questionId,
      variantType: 'REWORDED',
    });
    await transitionQuestion(prisma, admin, { questionId: a.questionId, action: 'unpublish' });
    expect((await row(a.questionId)).isPublic).toBe(false);
    await publishVersion(prisma, admin, { questionId: a.questionId, versionId: a.versionId });
    expect((await row(a.questionId)).isPublic).toBe(true);
    await prisma.question.update({ where: { id: a.questionId }, data: { examOnly: true } });
    await prisma.$transaction((tx) => refreshQuestionSearch(a.questionId, tx));
    expect((await row(a.questionId)).isPublic).toBe(false);

    const good = await row(a.questionId);
    await prisma.questionSearch.update({
      where: { questionId: a.questionId },
      data: {
        subjectIds: [],
        chapterIds: [t.che.ch2.id],
        years: [1999],
        latestYear: 1999,
        examBodyIds: [],
      },
    });
    await prisma.$transaction((tx) => refreshQuestionSearch(a.questionId, tx));
    expect(await row(a.questionId)).toEqual(good);
    await prisma.$transaction((tx) => refreshQuestionSearch(a.questionId, tx));
    expect(await row(a.questionId)).toEqual(good);
  });
});

describe('families (B.1 criterion 5; fix #10)', () => {
  const join = (familyId: string, questionId: string, variantType = 'REWORDED') =>
    addFamilyMember(prisma, editor, { familyId, questionId, variantType });

  it('one family per question; EXACT_REPEAT warns; the first member becomes representative', async () => {
    const a = await newQ();
    const f1 = await createFamily(prisma, editor, { titleBn: 'পরিবার' });
    const f2 = await createFamily(prisma, editor, {});
    if (!f1.ok || !f2.ok) throw new Error('setup');
    expect(await join(f1.familyId, a.questionId, 'EXACT_REPEAT')).toMatchObject({
      ok: true,
      warnings: ['EXACT_REPEAT_PREFER_APPEARANCE'],
    });
    expect(await join(f2.familyId, a.questionId)).toMatchObject({ error: 'already_in_family' });
    expect(
      (await prisma.questionFamily.findUniqueOrThrow({ where: { id: f1.familyId } }))
        .representativeQuestionId,
    ).toBe(a.questionId);
  });

  it('removing the representative reassigns in one transaction (most verified appearances, then oldest) and clears on the last', async () => {
    const [a, b, c] = [await newQ(), await newQ(), await newQ()];
    const f = await createFamily(prisma, editor, {});
    if (!f.ok) throw new Error('setup');
    for (const q of [a, b, c]) await join(f.familyId, q.questionId);
    const s1 = await src({ examYear: 2024 });
    const s2 = await src({ examYear: 2025 });
    await appear(editor, c.questionId, s1, 1, { verificationStatus: 'VERIFIED' });
    await appear(editor, c.questionId, s2, 1, { verificationStatus: 'HUMAN_CHECKED' });
    await appear(editor, b.questionId, s1, 2, { verificationStatus: 'VERIFIED' });
    const rep = async () =>
      (await prisma.questionFamily.findUniqueOrThrow({ where: { id: f.familyId } }))
        .representativeQuestionId;
    expect(await rep()).toBe(a.questionId);
    expect(await removeFamilyMember(prisma, editor, { questionId: a.questionId })).toMatchObject({
      ok: true,
    });
    expect(await rep()).toBe(c.questionId);
    await removeFamilyMember(prisma, editor, { questionId: c.questionId });
    expect(await rep()).toBe(b.questionId);
    await removeFamilyMember(prisma, editor, { questionId: b.questionId });
    expect(await rep()).toBeNull();
    expect(await prisma.question.count()).toBe(3); // membership changes never delete a question
    expect(await removeFamilyMember(prisma, editor, { questionId: b.questionId })).toMatchObject({
      error: 'not_in_family',
    });
  });

  it('moves a member between families (the old representative is reassigned), then set/archive', async () => {
    const [a, b] = [await newQ(), await newQ()];
    const f1 = await createFamily(prisma, editor, {});
    const f2 = await createFamily(prisma, editor, {});
    if (!f1.ok || !f2.ok) throw new Error('setup');
    for (const q of [a, b]) await join(f1.familyId, q.questionId);
    expect(
      await moveFamilyMember(prisma, editor, {
        familyId: f2.familyId,
        questionId: a.questionId,
        variantType: 'CONCEPT_SAME',
      }),
    ).toMatchObject({ ok: true });
    expect(
      (await prisma.questionFamily.findUniqueOrThrow({ where: { id: f1.familyId } }))
        .representativeQuestionId,
    ).toBe(b.questionId);
    expect(
      (await prisma.familyMember.findUniqueOrThrow({ where: { questionId: a.questionId } }))
        .familyId,
    ).toBe(f2.familyId);
    expect(await audits(editor, 'family.member.move')).toBe(1);
    expect(
      await setRepresentative(prisma, editor, { familyId: f1.familyId, questionId: a.questionId }),
    ).toMatchObject({ error: 'not_in_family' });
    expect(await archiveFamily(prisma, editor, { familyId: f2.familyId })).toMatchObject({
      ok: true,
    });
    expect(await join(f2.familyId, b.questionId)).toMatchObject({ error: 'family_archived' });
  });
});

describe('Content Editor subject scoping (PRD C.0)', () => {
  it('a scoped editor edits only questions in their subjects; unscoped editors and Content Admin edit all', async () => {
    const phyEd = await actorWith(['CONTENT_EDITOR'], [t.phy.subject.id]);
    const cheEd = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const q = await newQ();
    await addMapping(prisma, admin, { questionId: q.questionId, chapterId: t.phy.ch1.id });
    const edit = (who: QuestionActor) =>
      createVersion(prisma, who, {
        questionId: q.questionId,
        content: mcq('নতুন প্রশ্ন'),
        changeNote: 'সংশোধন',
        changeKind: 'TYPO',
      });
    await expect(edit(cheEd)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await prisma.questionVersion.count({ where: { questionId: q.questionId } })).toBe(1);
    expect(await edit(phyEd)).toMatchObject({ ok: true });
    expect(await edit(editor)).toMatchObject({ ok: true }); // no assignment = all subjects
    expect(await edit(admin)).toMatchObject({ ok: true });
  });

  it('covers publish, transitions, passage edits, mappings, appearances and families', async () => {
    const cheEd = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const q = await newQ();
    const other = await newQ();
    await addMapping(prisma, admin, { questionId: q.questionId, chapterId: t.phy.ch1.id });
    const s = await src(); // physics source
    const forbidden = { code: 'FORBIDDEN' };
    await expect(
      publishVersion(prisma, cheEd, { questionId: q.questionId, versionId: q.versionId }),
    ).rejects.toMatchObject(forbidden);
    await expect(
      transitionQuestion(prisma, cheEd, { questionId: q.questionId, action: 'unpublish' }),
    ).rejects.toMatchObject(forbidden);
    await expect(
      addMapping(prisma, cheEd, { questionId: q.questionId, chapterId: t.che.ch1.id }),
    ).rejects.toMatchObject(forbidden);
    // The unmapped question is open to them, but the physics source is not theirs.
    await expect(appear(cheEd, other.questionId, s, 1)).rejects.toMatchObject(forbidden);
    const fam = await createFamily(prisma, admin, {});
    if (!fam.ok) throw new Error('setup');
    await expect(
      addFamilyMember(prisma, cheEd, {
        familyId: fam.familyId,
        questionId: q.questionId,
        variantType: 'REWORDED',
      }),
    ).rejects.toMatchObject(forbidden);
    // Passage edits need EVERY member in scope.
    const g = await createStimulusGroup(prisma, admin, { body: 'অনুচ্ছেদ' });
    if (!g.ok) throw new Error('setup');
    const m1 = await createQuestion(prisma, admin, {
      content: mcq('১'),
      stimulus: { groupId: g.stimulusGroupId, order: 1 },
      publish: true,
    });
    if (!m1.ok) throw new Error('setup');
    await addMapping(prisma, admin, { questionId: m1.questionId, chapterId: t.phy.ch1.id });
    await expect(
      editPassage(prisma, cheEd, {
        stimulusGroupId: g.stimulusGroupId,
        body: 'নতুন',
        changeNote: 'x',
        changeKind: 'TYPO',
      }),
    ).rejects.toMatchObject(forbidden);
    expect(await prisma.stimulusGroup.count()).toBe(1);
  });

  it('an unmapped question is open to any editor, but they may map it only into their own subjects', async () => {
    const cheEd = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const q = await newQ();
    expect(
      await createVersion(prisma, cheEd, {
        questionId: q.questionId,
        content: mcq('x'),
        changeNote: 'ঠিক',
        changeKind: 'TYPO',
      }),
    ).toMatchObject({ ok: true });
    await expect(
      addMapping(prisma, cheEd, { questionId: q.questionId, chapterId: t.phy.ch1.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(
      await addMapping(prisma, cheEd, { questionId: q.questionId, chapterId: t.che.ch1.id }),
    ).toMatchObject({ ok: true });
    // Mapped to both subjects: either editor can open it, but removes only their own mapping.
    await addMapping(prisma, admin, { questionId: q.questionId, chapterId: t.phy.ch1.id });
    const rows = await prisma.questionAcademicMapping.findMany({
      where: { questionId: q.questionId },
    });
    const phyRow = rows.find((r) => r.chapterId === t.phy.ch1.id);
    await expect(
      removeMapping(prisma, cheEd, { questionId: q.questionId, mappingId: phyRow?.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(
      await prisma.questionAcademicMapping.count({ where: { questionId: q.questionId } }),
    ).toBe(2);
  });

  it.each<[string, Role[]]>([
    ['Student', ['STUDENT']],
    ['Teacher', ['TEACHER']],
    ['Admin', ['ADMIN']],
  ])('%s cannot use any S5 write path; nothing is written', async (_n, roles) => {
    const who = await actorWith(roles);
    const q = await newQ();
    const calls = [
      () => addMapping(prisma, who, { questionId: q.questionId, chapterId: t.phy.ch1.id }),
      () => replaceMappings(prisma, who, { questionId: q.questionId, mappings: [] }),
      () => createFamily(prisma, who, {}),
      () => removeFamilyMember(prisma, who, { questionId: q.questionId }),
      () => appear(who, q.questionId, uuidv7(), 1),
      () => listNeedsChapter(prisma, who),
    ];
    for (const c of calls) await expect(c()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await prisma.questionAcademicMapping.count()).toBe(0);
    expect(await prisma.questionFamily.count()).toBe(0);
  });
});

describe('archive-impact counts (P1-S3 placeholders, now wired)', () => {
  it('counts distinct live questions per node and ACTIVE sources per node and per exam body', async () => {
    const [a, b, gone] = [await newQ(), await newQ(), await newQ()];
    await addMapping(prisma, admin, {
      questionId: a.questionId,
      chapterId: t.phy.ch1.id,
      topicId: t.phy.topic.id,
    });
    await addMapping(prisma, admin, { questionId: a.questionId, chapterId: t.phy.ch2.id }); // same paper: once
    await addMapping(prisma, admin, { questionId: b.questionId, chapterId: t.phy.ch2.id });
    await addMapping(prisma, admin, { questionId: gone.questionId, chapterId: t.phy.ch1.id });
    await transitionQuestion(prisma, admin, { questionId: gone.questionId, action: 'archive' });
    const s = await src();
    await src({ examYear: 2020, examBodyId: t.comilla.id });
    await appear(admin, a.questionId, s, 1);

    type Kind = 'level' | 'subject' | 'paper' | 'chapter' | 'topic';
    const impact = (kind: Kind, id: string) => nodeImpact(prisma, admin, { id, kind });
    expect(await impact('topic', t.phy.topic.id)).toMatchObject({
      questionCount: 1,
      sourceCount: 0,
    });
    expect(await impact('chapter', t.phy.ch1.id)).toMatchObject({ questionCount: 1 }); // archived excluded
    expect(await impact('chapter', t.phy.ch2.id)).toMatchObject({ questionCount: 2 });
    expect(await impact('paper', t.phy.paper.id)).toMatchObject({
      questionCount: 2,
      sourceCount: 2,
    });
    expect(await impact('subject', t.phy.subject.id)).toMatchObject({
      questionCount: 2,
      sourceCount: 2,
    });
    expect(await impact('subject', t.che.subject.id)).toMatchObject({
      questionCount: 0,
      sourceCount: 0,
    });
    expect(await impact('level', t.level.id)).toMatchObject({ questionCount: 2, sourceCount: 2 });
    expect(await examBodyImpact(prisma, admin, { id: t.dhaka.id })).toMatchObject({
      sourceCount: 1,
      questionCount: 1,
    });
    expect(await examBodyImpact(prisma, admin, { id: t.comilla.id })).toMatchObject({
      sourceCount: 1,
      questionCount: 0,
    });
    await setExamSourceStatus(prisma, admin, { id: s, status: 'ARCHIVED' });
    expect(await examBodyImpact(prisma, admin, { id: t.dhaka.id })).toMatchObject({
      sourceCount: 0,
      questionCount: 0,
    });

    const flat = (ns: Awaited<ReturnType<typeof loadAcademicTree>>): Record<string, number> =>
      Object.fromEntries(
        ns.flatMap((n) => [[n.id, n.questionCount], ...Object.entries(flat(n.children))]),
      );
    const counts = flat(await loadAcademicTree(prisma));
    expect(counts[t.phy.subject.id]).toBe(2);
    expect(counts[t.phy.ch2.id]).toBe(2);
    expect(counts[t.che.subject.id]).toBe(0);
  });
});
