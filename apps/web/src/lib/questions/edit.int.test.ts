import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests } from '@hsc/db';
import { DomainError } from '@/lib/auth/errors';
import { testPrisma, wipeUsers, makeUser } from '@/lib/auth/test-helpers';
import {
  actorWith,
  adminTree,
  cq,
  mcq,
  newQuestion,
  submittedAttemptOn,
  type AdminTree,
} from './admin-test-world';
import { addMapping } from './mappings';
import {
  createQuestionFromEditor,
  previewContent,
  restoreVersion,
  updateQuestionMeta,
} from './edit';
import { createVersion, publishVersion, type QuestionActor } from './service';

// P2-S9a editor save path (PRD J.3, J.4, E.2) against a real PostgreSQL: version N+1 with the old rows untouched,
// answer-key confirmation and correction notices, report auto-close, restore, metadata, scoping and Bijoy refusal.
const prisma = testPrisma();
// Bijoy (ANSI) text typed on an English layout: the editor must refuse it before anything is written.
const BIJOY = 'AvgvK‡K ‡`Lvi Rb¨ Kv‡Q Avmyb';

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

const searchText = (id: string) =>
  prisma.questionSearch.findUniqueOrThrow({
    where: { questionId: id },
    select: { searchText: true },
  });

async function published(actor = admin, content = mcq()) {
  const r = await newQuestion(actor, content, { publish: true });
  return r;
}

describe('editor save = new immutable version (OV-21)', () => {
  it('creates v2, keeps every v1 row byte-for-byte, recomputes hashes and refreshes the search row', async () => {
    const q = await published();
    const v1Rows = async () => ({
      version: await prisma.questionVersion.findUniqueOrThrow({ where: { id: q.versionId } }),
      options: await prisma.mcqOption.findMany({
        where: { questionVersionId: q.versionId },
        orderBy: { position: 'asc' },
      }),
      key: await prisma.mcqAnswerKey.findMany({ where: { questionVersionId: q.versionId } }),
      expl: await prisma.questionExplanation.findMany({
        where: { questionVersionId: q.versionId },
      }),
    });
    const before = await v1Rows();
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: 'সরল ছন্দিত গতির পর্যায়কাল কোনটি? (সংশোধিত)' }),
      changeNote: 'প্রশ্নে বন্ধনী যোগ',
      changeKind: 'TYPO',
      expectedVersionNo: 1,
      guardAnswerKey: true,
      makeCurrent: true,
    });
    expect(r).toMatchObject({ ok: true, versionNo: 2, current: true, changeKind: 'TYPO' });
    expect(await v1Rows()).toEqual(before);
    const v2 = await prisma.questionVersion.findFirstOrThrow({
      where: { questionId: q.questionId, versionNo: 2 },
    });
    expect(v2.changeNote).toBe('প্রশ্নে বন্ধনী যোগ');
    expect(v2.duplicateHash).not.toBe(before.version.duplicateHash);
    expect(v2.versionHash).not.toBe(before.version.versionHash);
    const cur = await prisma.question.findUniqueOrThrow({
      where: { id: q.questionId },
      select: { currentVersionId: true, status: true },
    });
    expect(cur).toEqual({ currentVersionId: v2.id, status: 'PUBLISHED' });
    expect((await searchText(q.questionId)).searchText).toContain('সংশোধিত');
    expect(
      await prisma.auditLog.count({
        where: { action: 'question.version.create', entityId: q.questionId },
      }),
    ).toBe(1);
  });

  it('requires a change note and refuses a Bijoy-encoded stem; nothing is written', async () => {
    const q = await published();
    const versions = () => prisma.questionVersion.count({ where: { questionId: q.questionId } });
    expect(
      await createVersion(prisma, admin, {
        questionId: q.questionId,
        content: mcq({ stem: 'অন্য প্রশ্ন' }),
        changeNote: '   ',
        changeKind: 'OTHER',
      }),
    ).toMatchObject({ ok: false, error: 'invalid' });
    // "Avgvi" is the Bijoy spelling of a Bengali word typed on an English layout.
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: BIJOY }),
      changeNote: 'test',
      changeKind: 'OTHER',
    });
    expect(r).toMatchObject({ ok: false, error: 'invalid' });
    expect(await versions()).toBe(1);
  });

  it('reports version_conflict when someone saved first (expectedVersionNo is stale)', async () => {
    const q = await published();
    const save = (stem: string, expected: number) =>
      createVersion(prisma, admin, {
        questionId: q.questionId,
        content: mcq({ stem }),
        changeNote: 'x',
        changeKind: 'TYPO',
        expectedVersionNo: expected,
        makeCurrent: true,
      });
    expect(await save('প্রথম সম্পাদনা', 1)).toMatchObject({ ok: true, versionNo: 2 });
    expect(await save('দ্বিতীয় সম্পাদনা', 1)).toMatchObject({ ok: false, error: 'version_conflict' });
    expect(await prisma.questionVersion.count({ where: { questionId: q.questionId } })).toBe(2);
  });

  it('a Content Editor saving a PUBLISHED question live is allowed only with question.publish (editor has it); Admin never edits', async () => {
    const q = await published();
    const adminOnly = await actorWith(['ADMIN']);
    await expect(
      createVersion(prisma, adminOnly, {
        questionId: q.questionId,
        content: mcq({ stem: 'অন্য' }),
        changeNote: 'x',
        changeKind: 'TYPO',
      }),
    ).rejects.toBeInstanceOf(DomainError);
    const r = await createVersion(prisma, editor, {
      questionId: q.questionId,
      content: mcq({ stem: 'সম্পাদক সম্পাদনা' }),
      changeNote: 'x',
      changeKind: 'TYPO',
      makeCurrent: true,
    });
    expect(r.ok).toBe(true);
  });
});

describe('answer key correction (OV-22, PRD J.4)', () => {
  const newKey = () => mcq({ correctOption: 2 });

  it('asks for confirmation first with the impact, writing nothing', async () => {
    const q = await published();
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    await submittedAttemptOn(student.id, q.questionId, q.versionId);
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: newKey(),
      changeNote: 'উত্তর ভুল ছিল',
      changeKind: 'OTHER',
      guardAnswerKey: true,
      makeCurrent: true,
    });
    expect(r).toMatchObject({ ok: false, error: 'answer_key_changed', impact: 1 });
    expect(await prisma.questionVersion.count({ where: { questionId: q.questionId } })).toBe(1);
  });

  it('confirmed: saves ANSWER_KEY_CORRECTION, creates notices for submitted attempts only, never rescores', async () => {
    const q = await published();
    const s1 = await makeUser(prisma, { roles: ['STUDENT'] });
    const s2 = await makeUser(prisma, { roles: ['STUDENT'] });
    const done = await submittedAttemptOn(s1.id, q.questionId, q.versionId);
    await prisma.examAttempt.update({
      where: { id: done.attemptId },
      data: { scoreTotal: '1', correctCount: 1, wrongCount: 0, unansweredCount: 0 },
    });
    const live = await submittedAttemptOn(s2.id, q.questionId, q.versionId, 'IN_PROGRESS');
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: newKey(),
      changeNote: 'উত্তর ভুল ছিল',
      changeKind: 'OTHER',
      guardAnswerKey: true,
      confirmAnswerKeyChange: true,
      makeCurrent: true,
    });
    expect(r).toMatchObject({
      ok: true,
      versionNo: 2,
      changeKind: 'ANSWER_KEY_CORRECTION',
      notices: 1,
    });
    if (!r.ok) throw new Error('unreachable');
    const notices = await prisma.attemptCorrectionNotice.findMany();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      attemptItemId: done.itemId,
      newVersionId: r.versionId,
      kind: 'ANSWER_KEY_CORRECTION',
    });
    expect(notices.some((n) => n.attemptItemId === live.itemId)).toBe(false);
    const attempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: done.attemptId } });
    expect(Number(attempt.scoreTotal)).toBe(1); // history is never rescored
    const item = await prisma.attemptItem.findUniqueOrThrow({ where: { id: done.itemId } });
    expect(item.questionVersionId).toBe(q.versionId); // the attempt stays pinned to what the student saw
  });

  it('an unchanged key with kind ANSWER_KEY_CORRECTION is refused (KEY_UNCHANGED)', async () => {
    const q = await published();
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: 'অন্য প্রশ্ন একই উত্তর' }),
      changeNote: 'x',
      changeKind: 'ANSWER_KEY_CORRECTION',
      guardAnswerKey: true,
      makeCurrent: true,
    });
    expect(r).toMatchObject({ ok: false, error: 'invalid' });
  });

  it('closes the open reports as FIXED pointing at the NEW version (opened from ADM-14)', async () => {
    const q = await published();
    const mk = async (status: 'OPEN' | 'IN_REVIEW' | 'REJECTED') =>
      prisma.mistakeReport.create({
        data: {
          id: uuidv7(),
          questionId: q.questionId,
          questionVersionId: q.versionId,
          // one live report per user and question (MistakeReport_live_user_key)
          userId: (await makeUser(prisma, { roles: ['STUDENT'] })).id,
          category: 'WRONG_ANSWER',
          status,
        },
      });
    const open = await mk('OPEN');
    const review = await mk('IN_REVIEW');
    const rejected = await mk('REJECTED');
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: newKey(),
      changeNote: 'উত্তর ঠিক করা',
      changeKind: 'OTHER',
      guardAnswerKey: true,
      confirmAnswerKeyChange: true,
      makeCurrent: true,
      closeReports: true,
    });
    expect(r).toMatchObject({ ok: true, reportsClosed: 2 });
    if (!r.ok) throw new Error('unreachable');
    const rows = await prisma.mistakeReport.findMany({
      where: { id: { in: [open.id, review.id, rejected.id] } },
    });
    const by = (id: string) => rows.find((x) => x.id === id);
    expect(by(open.id)).toMatchObject({ status: 'FIXED', fixedInVersionId: r.versionId });
    expect(by(review.id)).toMatchObject({ status: 'FIXED', fixedInVersionId: r.versionId });
    expect(by(rejected.id)).toMatchObject({ status: 'REJECTED', fixedInVersionId: null });
  });

  it('without closeReports the reports are left alone', async () => {
    const q = await published();
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    const rep = await prisma.mistakeReport.create({
      data: {
        id: uuidv7(),
        questionId: q.questionId,
        questionVersionId: q.versionId,
        userId: student.id,
        category: 'TYPO',
      },
    });
    await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: 'টাইপো ঠিক' }),
      changeNote: 'x',
      changeKind: 'TYPO',
      makeCurrent: true,
    });
    expect((await prisma.mistakeReport.findUniqueOrThrow({ where: { id: rep.id } })).status).toBe(
      'OPEN',
    );
  });
});

describe('exams keep their pinned version when a question goes live with a new one', () => {
  it('leaves DRAFT and PUBLISHED exam questions on their pinned version (model tests re-pin at exam publish, P2-S6b)', async () => {
    const q = await published();
    const owner = await makeUser(prisma, { roles: ['STUDENT'] });
    const mkExam = (title: string) =>
      prisma.exam.create({
        data: {
          id: uuidv7(),
          kind: 'MODEL_TEST',
          title,
          ownerType: 'PLATFORM',
          createdById: owner.id,
          durationSeconds: 600,
          status: 'DRAFT',
        },
      });
    const draft = await mkExam('draft');
    const pub = await mkExam('published');
    // ExamQuestion rows can only be written while the exam is a draft (0014 trigger); publish afterwards.
    for (const e of [draft, pub])
      await prisma.examQuestion.create({
        data: {
          id: uuidv7(),
          examId: e.id,
          position: 1,
          questionId: q.questionId,
          questionVersionId: q.versionId,
          marks: '1',
          negativeMarks: '0',
        },
      });
    await prisma.exam.update({ where: { id: pub.id }, data: { status: 'PUBLISHED' } });
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: 'নতুন বাক্য' }),
      changeNote: 'x',
      changeKind: 'TYPO',
      makeCurrent: true,
    });
    expect(r).toMatchObject({ ok: true, current: true });
    if (!r.ok) throw new Error('unreachable');
    const eq = (examId: string) => prisma.examQuestion.findFirstOrThrow({ where: { examId } });
    // Neither moves: the draft is flagged "outdated" by the model-test editor and re-pinned when the exam is published.
    expect((await eq(draft.id)).questionVersionId).toBe(q.versionId);
    expect((await eq(pub.id)).questionVersionId).toBe(q.versionId);
  });
});

describe('restore as new version (OV-23)', () => {
  it('copies v1 into a new v3, leaving v1 and v2 untouched', async () => {
    const q = await published();
    await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: 'দ্বিতীয় রূপ' }),
      changeNote: 'x',
      changeKind: 'TYPO',
      makeCurrent: true,
    });
    const r = await restoreVersion(prisma, admin, {
      publicCode: q.publicCode,
      versionNo: 1,
      changeKind: 'OTHER',
      changeNote: 'পুরনো রূপই ঠিক ছিল',
      expectedVersionNo: 2,
    });
    expect(r).toMatchObject({ ok: true, versionNo: 3, current: true });
    const ver = (versionNo: number) =>
      prisma.questionVersion.findFirstOrThrow({ where: { questionId: q.questionId, versionNo } });
    const v1 = await ver(1);
    const v2 = await ver(2);
    const v3 = await ver(3);
    expect(v3.stemSource).toBe(v1.stemSource);
    expect(v3.duplicateHash).toBe(v1.duplicateHash);
    expect(v3.changeNote).toContain('v1');
    expect(v2.stemSource).toBe('দ্বিতীয় রূপ');
    expect(
      (await prisma.question.findUniqueOrThrow({ where: { id: q.questionId } })).currentVersionId,
    ).toBe(v3.id);
  });

  it('restoring a version with a different key needs the OV-22 confirmation', async () => {
    const q = await published();
    await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ correctOption: 3 }),
      changeNote: 'key',
      changeKind: 'ANSWER_KEY_CORRECTION',
      makeCurrent: true,
    });
    const base = {
      publicCode: q.publicCode,
      versionNo: 1,
      changeKind: 'OTHER' as const,
      changeNote: 'ফিরে যাও',
      expectedVersionNo: 2,
    };
    expect(await restoreVersion(prisma, admin, base)).toMatchObject({
      ok: false,
      error: 'answer_key_changed',
    });
    expect(
      await restoreVersion(prisma, admin, { ...base, confirmAnswerKeyChange: true }),
    ).toMatchObject({ ok: true, changeKind: 'ANSWER_KEY_CORRECTION' });
  });

  it('refuses an unknown version and a stale expectedVersionNo', async () => {
    const q = await published();
    const base = { publicCode: q.publicCode, changeKind: 'OTHER' as const, changeNote: 'x' };
    expect(
      await restoreVersion(prisma, admin, { ...base, versionNo: 9, expectedVersionNo: 1 }),
    ).toMatchObject({
      ok: false,
      error: 'version_not_found',
    });
    expect(
      await restoreVersion(prisma, admin, { ...base, versionNo: 1, expectedVersionNo: 5 }),
    ).toMatchObject({
      ok: false,
      error: 'version_conflict',
    });
  });
});

describe('metadata: rights, source, examOnly (no new version)', () => {
  it('editors set rights and source; unrestricted sources, nothing is blocked, no version is created', async () => {
    const q = await published(editor);
    const r = await updateQuestionMeta(prisma, editor, {
      publicCode: q.publicCode,
      rightsStatus: 'THIRD_PARTY_UNLICENSED',
      sourceType: 'GUIDE_BOOK',
      sourceNote: 'পৃষ্ঠা ৪২',
    });
    expect(r).toMatchObject({ ok: true, changed: ['rightsStatus', 'sourceType', 'sourceNote'] });
    expect(await prisma.questionVersion.count({ where: { questionId: q.questionId } })).toBe(1);
    const row = await prisma.question.findUniqueOrThrow({ where: { id: q.questionId } });
    expect(row).toMatchObject({ rightsStatus: 'THIRD_PARTY_UNLICENSED', status: 'PUBLISHED' });
  });

  it('examOnly is Content Admin / Super Admin only and refreshes the search row', async () => {
    const q = await published(editor);
    await expect(
      updateQuestionMeta(prisma, editor, { publicCode: q.publicCode, examOnly: true }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const r = await updateQuestionMeta(prisma, admin, { publicCode: q.publicCode, examOnly: true });
    expect(r).toMatchObject({ ok: true, publicChanged: true });
    const s = await prisma.questionSearch.findUniqueOrThrow({
      where: { questionId: q.questionId },
    });
    expect(s.isPublic).toBe(false);
  });
});

describe('Content Editor scoping (EditorSubjectAssignment)', () => {
  it('an editor assigned to Chemistry cannot version or classify a Physics question; unmapped ones stay open', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const phy = await published(admin);
    const unmapped = await published(admin, mcq({ stem: 'অন্য প্রশ্ন' }));
    const m = await addMapping(prisma, admin, {
      questionId: phy.questionId,
      chapterId: t.phy.ch1.id,
      source: 'EDITOR',
    });
    expect(m.ok).toBe(true);
    await expect(
      createVersion(prisma, chemEditor, {
        questionId: phy.questionId,
        content: mcq({ stem: 'পদার্থ সম্পাদনা' }),
        changeNote: 'x',
        changeKind: 'TYPO',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      updateQuestionMeta(prisma, chemEditor, {
        publicCode: phy.publicCode,
        rightsStatus: 'ORIGINAL',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const ok = await createVersion(prisma, chemEditor, {
      questionId: unmapped.questionId,
      content: mcq({ stem: 'আমার প্রশ্ন সম্পাদনা' }),
      changeNote: 'x',
      changeKind: 'TYPO',
      makeCurrent: true,
    });
    expect(ok.ok).toBe(true);
    expect(await prisma.questionVersion.count({ where: { questionId: phy.questionId } })).toBe(1);
  });
});

describe('createQuestionFromEditor (ADM-10)', () => {
  it('creates a DRAFT with a new passage and a first mapping in one transaction', async () => {
    const r = await createQuestionFromEditor(prisma, editor, {
      create: { content: mcq() },
      stimulus: { kind: 'new', body: 'একটি উদ্দীপক অনুচ্ছেদ' },
      mapping: { chapterId: t.phy.ch1.id },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('unreachable');
    const q = await prisma.question.findUniqueOrThrow({
      where: { id: r.questionId },
      include: { mappings: true },
    });
    expect(q.status).toBe('DRAFT');
    expect(q.stimulusGroupId).not.toBeNull();
    expect(q.mappings).toHaveLength(1);
    expect(q.mappings[0]?.isPrimary).toBe(true);
  });

  it('rolls back the passage when the question is refused (nothing half-created)', async () => {
    const groups = () => prisma.stimulusGroup.count();
    const before = await groups();
    const r = await createQuestionFromEditor(prisma, editor, {
      create: { content: mcq({ stem: BIJOY }) },
      stimulus: { kind: 'new', body: 'উদ্দীপক' },
    });
    expect(r).toMatchObject({ ok: false, error: 'invalid' });
    expect(await groups()).toBe(before);
  });

  it('rolls back question and passage when the chapter does not exist', async () => {
    const before = await prisma.question.count();
    const groups = await prisma.stimulusGroup.count();
    const r = await createQuestionFromEditor(prisma, editor, {
      create: { content: mcq() },
      stimulus: { kind: 'new', body: 'উদ্দীপক' },
      mapping: { chapterId: uuidv7() },
    });
    expect(r.ok).toBe(false);
    expect(await prisma.question.count()).toBe(before);
    expect(await prisma.stimulusGroup.count()).toBe(groups);
  });

  it('CQ question has no passage option', async () => {
    const r = await createQuestionFromEditor(prisma, editor, {
      create: { content: cq() },
      stimulus: { kind: 'new', body: 'উদ্দীপক' },
    });
    expect(r).toMatchObject({ ok: false, error: 'stimulus_invalid' });
  });
});

describe('live preview', () => {
  it('renders each rich field through the shared formatter and reports Bijoy as an issue', async () => {
    const p = await previewContent(prisma, editor, mcq({ stem: 'সূত্র $x^2$' }));
    expect(p.issues).toEqual([]);
    expect(p.html.stem).toContain('katex');
    const bad = await previewContent(prisma, editor, mcq({ stem: BIJOY }));
    expect(bad.issues.some((i) => i.path === 'stem')).toBe(true);
    await expect(
      previewContent(prisma, await actorWith(['STUDENT']), mcq()),
    ).rejects.toBeInstanceOf(DomainError);
  });
});

describe('publishVersion keeps the notice pipeline', () => {
  it('publishing a correction version creates the notices too', async () => {
    const q = await published();
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    await submittedAttemptOn(student.id, q.questionId, q.versionId);
    const v = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ correctOption: 4 }),
      changeNote: 'key',
      changeKind: 'ANSWER_KEY_CORRECTION',
      makeCurrent: false,
    });
    if (!v.ok) throw new Error(`save failed: ${v.error} ${JSON.stringify(v.issues)}`);
    expect(await prisma.attemptCorrectionNotice.count()).toBe(0);
    const pub = await publishVersion(prisma, admin, {
      questionId: q.questionId,
      versionId: v.versionId,
    });
    expect(pub.ok).toBe(true);
    expect(await prisma.attemptCorrectionNotice.count()).toBe(1);
  });
});
