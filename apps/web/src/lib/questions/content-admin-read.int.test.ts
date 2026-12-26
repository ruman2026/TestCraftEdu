import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests } from '@hsc/db';
import { loadDashboard } from '@/lib/admin/dashboard';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { loadFilterOptions, loadQuestionList } from './admin-read';
import { actorWith, adminTree, mcq, newQuestion, type AdminTree } from './admin-test-world';
import { addAppearance } from './appearances';
import { recordDuplicatePair } from './duplicates';
import { bulkCreateExamSources } from './exam-source-admin';
import { addMapping } from './mappings';
import { listScopeSubjectIds } from './scope';
import { updateQuestionMeta } from './edit';
import {
  compareVersions,
  inEditorScope,
  loadEditor,
  loadPreviewForViewer,
  loadSourceOptions,
} from './editor-read';
import { createVersion, transitionQuestion, type QuestionActor } from './service';

// P2-S9a read side: ADM-07 filters (status, topic, exam-only, rights, editor scope) and the ADM-01 dashboard.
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

const q = (stem: string, publish = false) =>
  newQuestion(admin, mcq({ stem: `${stem} ${Math.random()}` }), { publish });
const map = (id: string, chapterId: string, topicId: string | null = null) =>
  addMapping(prisma, admin, { questionId: id, chapterId, topicId, source: 'EDITOR' });
const codes = async (f: Parameters<typeof loadQuestionList>[1]) =>
  (await loadQuestionList(prisma, f)).items.map((i) => i.publicCode).sort();

describe('ADM-07 filters', () => {
  it('status, examOnly, rights, topic and needs-chapter narrow the list; unknown combinations return nothing', async () => {
    const draft = await q('খসড়া');
    const live = await q('প্রকাশিত', true);
    const exam = await q('পরীক্ষাভিত্তিক', true);
    await updateQuestionMeta(prisma, admin, { publicCode: exam.publicCode, examOnly: true });
    await updateQuestionMeta(prisma, admin, {
      publicCode: live.publicCode,
      rightsStatus: 'LICENSED',
    });
    await map(live.questionId, t.phy.ch1.id, t.phy.topic.id);
    await map(draft.questionId, t.phy.ch1.id);
    expect(await codes({ status: 'DRAFT' })).toEqual([draft.publicCode]);
    expect(await codes({ status: 'PUBLISHED' })).toEqual([live.publicCode, exam.publicCode].sort());
    expect(await codes({ examOnly: true })).toEqual([exam.publicCode]);
    expect(await codes({ examOnly: false })).toEqual([draft.publicCode, live.publicCode].sort());
    expect(await codes({ rights: 'LICENSED' })).toEqual([live.publicCode]);
    expect(await codes({ topicId: t.phy.topic.id })).toEqual([live.publicCode]);
    expect(await codes({ needsChapter: true })).toEqual([exam.publicCode]);
    expect(await codes({ status: 'ARCHIVED' })).toEqual([]);
    await transitionQuestion(prisma, admin, { questionId: live.questionId, action: 'archive' });
    expect(await codes({ status: 'ARCHIVED' })).toEqual([live.publicCode]);
  });

  it('a scoped Content Editor sees their subjects and unmapped questions, never another subject’s', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const [mine, theirs, loose] = [await q('রসায়ন'), await q('পদার্থ'), await q('অশ্রেণিবদ্ধ')];
    await map(mine.questionId, t.che.ch1.id);
    await map(theirs.questionId, t.phy.ch1.id);
    const scope = listScopeSubjectIds(chemEditor.user);
    expect(scope).toEqual([t.che.subject.id]);
    expect(await codes({ scopeSubjectIds: scope ?? [] })).toEqual(
      [mine.publicCode, loose.publicCode].sort(),
    );
    // admins and the payments Admin are never scoped; an unassigned editor sees everything
    expect(listScopeSubjectIds(admin.user)).toBeNull();
    expect(listScopeSubjectIds((await actorWith(['CONTENT_EDITOR'])).user)).toBeNull();
    expect(listScopeSubjectIds((await actorWith(['ADMIN'], [t.che.subject.id])).user)).toBeNull();
    expect((await codes({})).length).toBe(3);
  });

  it('keyset pagination keeps its filters and never exceeds 100 per page', async () => {
    for (let i = 0; i < 5; i++) await q(`প্রশ্ন ${i}`);
    const p1 = await loadQuestionList(prisma, { status: 'DRAFT' }, { limit: 2 });
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).not.toBeNull();
    const p2 = await loadQuestionList(
      prisma,
      { status: 'DRAFT' },
      { limit: 2, cursor: p1.nextCursor! },
    );
    expect(p2.items.map((i) => i.publicCode)).not.toEqual(p1.items.map((i) => i.publicCode));
    expect((await loadQuestionList(prisma, {}, { limit: 5000 })).items.length).toBeLessThanOrEqual(
      100,
    );
  });

  it('filter options can include topics', async () => {
    const o = await loadFilterOptions(prisma, { topics: true });
    expect(o.topics).toHaveLength(2); // one topic per subject in the test tree
    expect(o.topics).toContainEqual({
      id: t.phy.topic.id,
      chapterId: t.phy.ch1.id,
      nameBn: t.phy.topic.nameBn,
    });
    expect((await loadFilterOptions(prisma)).topics).toEqual([]);
  });
});

describe('ADM-01 dashboard', () => {
  it('counts published and draft per paper, needs-chapter, missing explanations and open duplicates', async () => {
    const [a, b, c, d] = [
      await q('এক', true),
      await q('দুই', true),
      await q('তিন'),
      await q('চার', true),
    ];
    await map(a.questionId, t.phy.ch1.id);
    await map(b.questionId, t.phy.ch2.id);
    await map(c.questionId, t.phy.ch1.id);
    await map(d.questionId, t.che.ch1.id);
    // a published MCQ without any explanation (version written without one)
    const noExpl = await newQuestion(
      admin,
      { ...mcq({ stem: 'ব্যাখ্যা নেই' }), explanation: undefined },
      { publish: true },
    );
    await map(noExpl.questionId, t.che.ch1.id);
    await prisma.$transaction((tx) =>
      recordDuplicatePair(tx, a.questionId, b.questionId, 0.9, 'SCAN'),
    );
    const dash = await loadDashboard(prisma, admin.user);
    const phy = dash.subjects.find((s) => s.code === 'PHY')!;
    expect(phy.papers).toHaveLength(1);
    expect(phy.papers[0]).toMatchObject({ published: 2, draft: 1 });
    expect(dash.subjects.find((s) => s.code === 'CHE')!.papers[0]).toMatchObject({
      published: 2,
      draft: 0,
    });
    expect(dash.totals).toMatchObject({
      published: 4,
      draft: 1,
      needsChapter: 0,
      openDuplicates: 1,
      withoutExplanation: 1,
    });
  });

  it('role-gates the optional tiles: reports, payments, imports and per-member activity', async () => {
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    const x = await q('রিপোর্ট', true);
    await prisma.mistakeReport.create({
      data: {
        id: uuidv7(),
        questionId: x.questionId,
        questionVersionId: x.versionId,
        userId: student.id,
        category: 'TYPO',
      },
    });
    const editor = await actorWith(['CONTENT_EDITOR']);
    const asEditor = await loadDashboard(prisma, editor.user);
    expect(asEditor.totals).toMatchObject({
      openReports: 1,
      pendingPayments: null,
      importsInProgress: null,
    });
    expect(asEditor.activity).toBeNull();
    const asAdmin = await loadDashboard(prisma, admin.user);
    expect(asAdmin.totals).toMatchObject({ openReports: 1, importsInProgress: 0 });
    expect(asAdmin.activity).not.toBeNull();
    const payments = await loadDashboard(prisma, (await actorWith(['ADMIN'])).user);
    expect(payments.totals.pendingPayments).toBe(0);
    expect(payments.totals.importsInProgress).toBeNull();
    expect(payments.activity).toBeNull();
  });

  it('a scoped editor’s tiles count only their subjects plus unmapped questions', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const [mine, theirs] = [await q('রসায়ন', true), await q('পদার্থ', true)];
    await map(mine.questionId, t.che.ch1.id);
    await map(theirs.questionId, t.phy.ch1.id);
    const dash = await loadDashboard(prisma, chemEditor.user);
    expect(dash.subjects.map((s) => s.code)).toEqual(['CHE']);
    expect(dash.totals.published).toBe(1);
  });

  it('coverage grid: complete / total active board sources per (board, year)', async () => {
    const sources = await bulkCreateExamSources(prisma, admin, {
      examYear: 2025,
      examKind: 'HSC_BOARD',
      examBodyIds: [t.dhaka.id, t.comilla.id],
      papers: [
        {
          paperId: t.phy.paper.id,
          sections: [{ section: 'MCQ', expectedQuestionCount: 1 }, { section: 'CQ' }],
        },
      ],
    });
    expect(sources.ok).toBe(true);
    const done = await prisma.examSource.findFirstOrThrow({
      where: { examBodyId: t.dhaka.id, section: 'MCQ' },
    });
    const one = await q('উপস্থিতি', true);
    await addAppearance(prisma, admin, {
      questionId: one.questionId,
      examSourceId: done.id,
      questionNumberLabel: '1',
      sortKey: 1,
    });
    const dash = await loadDashboard(prisma, admin.user);
    expect(dash.coverage.years).toEqual([2025]);
    expect(dash.coverage.bodies.map((b) => b.code).sort()).toEqual(['COM', 'DHA']);
    const cell = (code: string) =>
      dash.coverage.cells.find((c) => c.bodyCode === code && c.year === 2025)!;
    expect(cell('DHA')).toMatchObject({ complete: 1, total: 2 });
    expect(cell('COM')).toMatchObject({ complete: 0, total: 2 });
  });

  it('weekly activity counts audited content work per member, newest week only', async () => {
    const editor = await actorWith(['CONTENT_EDITOR']);
    await newQuestion(editor, mcq({ stem: 'কাজ ১' }), { publish: true });
    await newQuestion(editor, mcq({ stem: 'কাজ ২' }));
    const dash = await loadDashboard(prisma, admin.user);
    const row = dash.activity!.find((a) => a.count >= 2);
    expect(row).toBeDefined();
    const later = await loadDashboard(prisma, admin.user, new Date(Date.now() + 8 * 24 * 3600_000));
    expect(later.activity).toEqual([]);
  });
});

describe('ADM-09 editor loader', () => {
  it('returns the live content with versions, mappings, appearances and audit; reports only for report handlers', async () => {
    const a = await q('সম্পাদনা', true);
    await map(a.questionId, t.phy.ch1.id, t.phy.topic.id);
    await createVersion(prisma, admin, {
      questionId: a.questionId,
      content: mcq({ stem: 'সম্পাদিত প্রশ্ন', correctOption: 3 }),
      changeNote: 'উত্তর বদল',
      changeKind: 'ANSWER_KEY_CORRECTION',
      makeCurrent: true,
    });
    const r = await loadEditor(prisma, admin.user, a.publicCode);
    if (r.kind !== 'ok') throw new Error('unreachable');
    expect(r.dto).toMatchObject({
      currentVersionNo: 2,
      latestVersionNo: 2,
      type: 'MCQ',
      status: 'PUBLISHED',
    });
    expect(r.dto.content).toMatchObject({ type: 'MCQ', stem: 'সম্পাদিত প্রশ্ন', correctOption: 3 });
    expect(r.dto.versions.map((v) => v.versionNo)).toEqual([2, 1]);
    expect(r.dto.mappings).toHaveLength(1);
    expect(r.dto.audit.length).toBeGreaterThan(0);
    expect(r.dto.reports).toEqual([]);
    const student = await actorWith(['STUDENT']);
    expect((await loadEditor(prisma, student.user, a.publicCode)).kind).toBe('forbidden'); // defence in depth: no edit right, no content
    expect(await loadEditor(prisma, admin.user, 'QZZZZZZ')).toEqual({ kind: 'not_found' });
  });

  it('an editor outside the question’s subject gets forbidden, never its content', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const a = await q('পদার্থের প্রশ্ন', true);
    await map(a.questionId, t.phy.ch1.id);
    expect(await loadEditor(prisma, chemEditor.user, a.publicCode)).toEqual({ kind: 'forbidden' });
    expect(await inEditorScope(prisma, chemEditor.user, a.questionId)).toBe(false);
    expect(await compareVersions(prisma, chemEditor.user, a.publicCode, 1, 1)).toBeNull();
  });

  it('the ADM-08 preview obeys the same subject scope (answers are never readable out of scope)', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const phyEditor = await actorWith(['CONTENT_EDITOR'], [t.phy.subject.id]);
    const a = await q('পদার্থের প্রিভিউ', true);
    await map(a.questionId, t.phy.ch1.id);
    expect(await loadPreviewForViewer(prisma, chemEditor.user, a.publicCode)).toEqual({
      kind: 'forbidden',
    });
    expect((await loadPreviewForViewer(prisma, phyEditor.user, a.publicCode)).kind).toBe('ok');
    expect((await loadPreviewForViewer(prisma, admin.user, a.publicCode)).kind).toBe('ok');
    expect(await loadPreviewForViewer(prisma, admin.user, 'QZZZZZZ')).toEqual({
      kind: 'not_found',
    });
  });

  it('compares two versions word by word and flags a changed answer key', async () => {
    const a = await q('তুলনা');
    const v2 = await createVersion(prisma, admin, {
      questionId: a.questionId,
      content: mcq({ stem: 'বদলানো তুলনা', correctOption: 2 }),
      changeNote: 'x',
      changeKind: 'ANSWER_KEY_CORRECTION',
    });
    expect(v2.ok).toBe(true);
    const d = await compareVersions(prisma, admin.user, a.publicCode, 1, 2);
    expect(d).not.toBeNull();
    expect(d!.answerKeyChanged).toBe(true);
    const stem = d!.fields.find((f) => f.label === 'stem')!;
    expect(stem.same).toBe(false);
    expect(stem.b.some((s) => s.changed)).toBe(true);
    expect(await compareVersions(prisma, admin.user, a.publicCode, 1, 9)).toBeNull();
  });

  it('source picker lists active, section-compatible sources of the question’s subject', async () => {
    const a = await q('উপস্থিতি');
    await map(a.questionId, t.phy.ch1.id);
    await bulkCreateExamSources(prisma, admin, {
      examYear: 2025,
      examKind: 'HSC_BOARD',
      examBodyIds: [t.dhaka.id],
      papers: [
        { paperId: t.phy.paper.id, sections: [{ section: 'MCQ' }, { section: 'CQ' }] },
        { paperId: t.che.paper.id, sections: [{ section: 'MCQ' }] },
      ],
    });
    const mcqOnly = await loadSourceOptions(prisma, a.questionId, 'MCQ');
    expect(mcqOnly).toHaveLength(1); // physics MCQ only: not the CQ section, not chemistry
    expect(mcqOnly[0]!.label).toContain('2025');
  });
});
