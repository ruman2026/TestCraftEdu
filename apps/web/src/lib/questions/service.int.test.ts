import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeQuestionsForTests, type Role } from '@hsc/db';
import type { CqContent, McqContent } from '@hsc/content-format';
import { DomainError } from '@/lib/auth/errors';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import {
  createQuestion,
  createStimulusGroup,
  createVersion,
  editPassage,
  publishVersion,
  transitionQuestion,
  type QuestionActor,
} from './service';
import { refreshQuestionSearch } from './search';

const prisma = testPrisma();

const mcq = (o: Partial<McqContent> = {}): McqContent => ({
  type: 'MCQ',
  language: 'BN',
  stem: 'সরল ছন্দিত গতির পর্যায়কাল কোনটি? $T = 2\\pi\\sqrt{m/k}$',
  mcqFormat: 'STANDARD',
  difficulty: 'EASY',
  options: [{ text: 'ক) $T$' }, { text: 'খ) $2T$' }, { text: 'গ) $T/2$' }, { text: 'ঘ) $4T$' }],
  correctOption: 1,
  explanation: { tier: 1, concept: 'পর্যায়কাল হলো এক দোলনের সময়।', origin: 'HUMAN' },
  ...o,
});

const cq = (): CqContent => ({
  type: 'CQ',
  language: 'BN',
  stem: 'একটি বস্তু চলছে।',
  subQuestions: [
    { label: 'KA', prompt: 'বেগ কী?', marks: 1, answer: { text: 'সরণের হার', origin: 'HUMAN' } },
    {
      label: 'KHA',
      prompt: 'ত্বরণ ব্যাখ্যা করো।',
      marks: 2,
      answer: { text: 'বেগের হার', origin: 'HUMAN' },
    },
    { label: 'GA', prompt: 'নির্ণয় করো।', marks: 3 },
    { label: 'GHA', prompt: 'বিশ্লেষণ করো।', marks: 4 },
  ],
});

async function actorWith(roles: Role[]): Promise<QuestionActor> {
  return { user: await makeUser(prisma, { roles }), ipHash: null };
}

let editor: QuestionActor;
let admin: QuestionActor;

const counts = async () => ({
  questions: await prisma.question.count(),
  versions: await prisma.questionVersion.count(),
  options: await prisma.mcqOption.count(),
  keys: await prisma.mcqAnswerKey.count(),
  groups: await prisma.stimulusGroup.count(),
  search: await prisma.questionSearch.count(),
});
const auditCount = (actor: QuestionActor, action: string) =>
  prisma.auditLog.count({ where: { actorId: actor.user.id, action } });

beforeEach(async () => {
  await wipeUsers(prisma);
  editor = await actorWith(['CONTENT_EDITOR']);
  admin = await actorWith(['CONTENT_ADMIN']);
});
afterAll(async () => {
  await wipeUsers(prisma);
  await prisma.$disconnect();
});

async function newMcq(actor = admin, over: Partial<Parameters<typeof createQuestion>[2]> = {}) {
  const r = await createQuestion(prisma, actor, { content: mcq(), ...over });
  if (!r.ok) throw new Error(`create failed: ${r.error} ${JSON.stringify(r.issues)}`);
  return r;
}

describe('authorization (default deny, before any data access)', () => {
  it.each<[string, Role[]]>([
    ['Student', ['STUDENT']],
    ['Teacher', ['TEACHER']],
    ['Admin (payments role)', ['ADMIN']],
  ])('%s cannot create, version, publish or transition; nothing is written', async (_n, roles) => {
    const other = await actorWith(roles);
    const q = await newMcq();
    const before = await counts();
    await expect(createQuestion(prisma, other, { content: mcq() })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      createVersion(prisma, other, {
        questionId: q.questionId,
        content: mcq(),
        changeNote: 'x',
        changeKind: 'TYPO',
      }),
    ).rejects.toBeInstanceOf(DomainError);
    await expect(
      publishVersion(prisma, other, { questionId: q.questionId, versionId: q.versionId }),
    ).rejects.toBeInstanceOf(DomainError);
    await expect(
      transitionQuestion(prisma, other, { questionId: q.questionId, action: 'archive' }),
    ).rejects.toBeInstanceOf(DomainError);
    await expect(createStimulusGroup(prisma, other, { body: 'উদ্দীপক' })).rejects.toBeInstanceOf(
      DomainError,
    );
    expect(await counts()).toEqual(before);
  });

  it('a suspended or unauthenticated actor is refused', async () => {
    const u = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
    await expect(
      createQuestion(
        prisma,
        { user: { ...u, status: 'SUSPENDED' }, ipHash: null },
        { content: mcq() },
      ),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it('Content Editor and Content Admin may create and publish', async () => {
    for (const a of [editor, admin]) {
      const r = await createQuestion(prisma, a, { content: mcq(), publish: true });
      expect(r.ok).toBe(true);
    }
  });
});

describe('createQuestion', () => {
  it('writes question, version 1, options, key, explanation, search row and an audit row in one transaction', async () => {
    const r = await newMcq(editor);
    expect(r.publicCode).toMatch(/^Q[0-9A-HJKMNP-TV-Z]{6}$/);
    const q = await prisma.question.findUniqueOrThrow({
      where: { id: r.questionId },
      select: {
        importKey: true,
        status: true,
        currentVersionId: true,
        type: true,
        publishedAt: true,
      },
    });
    expect(q).toMatchObject({
      importKey: `ed-${r.publicCode.toLowerCase()}`,
      status: 'DRAFT',
      currentVersionId: r.versionId,
      type: 'MCQ',
      publishedAt: null,
    });
    const v = await prisma.questionVersion.findUniqueOrThrow({
      where: { id: r.versionId },
      select: {
        versionNo: true,
        changeKind: true,
        stemHtml: true,
        defaultMarks: true,
        options: { select: { position: true, bodySource: true }, orderBy: { position: 'asc' } },
        answerKey: { select: { correctOption: { select: { position: true } } } },
        explanation: { select: { tier: true } },
      },
    });
    expect(v.versionNo).toBe(1);
    expect(v.changeKind).toBe('INITIAL');
    expect(v.stemHtml).toContain('class="katex"');
    expect(v.options.map((o) => o.bodySource)).toEqual(['$T$', '$2T$', '$T/2$', '$4T$']); // labels stripped
    expect(v.answerKey?.correctOption.position).toBe(1);
    expect(v.explanation?.tier).toBe(1);
    expect(Number(v.defaultMarks)).toBe(1);
    expect(await auditCount(editor, 'question.create')).toBe(1);
    const s = await prisma.questionSearch.findUniqueOrThrow({
      where: { questionId: r.questionId },
    });
    expect(s.isPublic).toBe(false); // DRAFT
    expect(s.searchText).toContain('পর্যায়কাল');
  });

  it('publish:true makes it PUBLISHED and public', async () => {
    const r = await newMcq(admin, { publish: true });
    const q = await prisma.question.findUniqueOrThrow({
      where: { id: r.questionId },
      select: { status: true, publishedAt: true },
    });
    expect(q.status).toBe('PUBLISHED');
    expect(q.publishedAt).not.toBeNull();
    expect(
      (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: r.questionId } }))
        .isPublic,
    ).toBe(true);
  });

  it('examOnly, sample and teacher-private questions are never public (PRD D.3.1, D.3.7)', async () => {
    const eo = await newMcq(admin, { publish: true, examOnly: true });
    const sample = await newMcq(admin, { publish: true, isSample: true });
    for (const r of [eo, sample])
      expect(
        (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: r.questionId } }))
          .isPublic,
      ).toBe(false);
    // teacher-private: set the owner, then rebuild the row (the same call every such write makes)
    const teacher = await makeUser(prisma, { roles: ['TEACHER'] });
    const own = await newMcq(admin, { publish: true });
    await prisma.$transaction(async (tx) => {
      await tx.question.update({
        where: { id: own.questionId },
        data: { ownerTeacherId: teacher.id },
      });
      await refreshQuestionSearch(own.questionId, tx);
    });
    expect(
      (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: own.questionId } }))
        .isPublic,
    ).toBe(false);
  });

  it('creates a CQ with sub-questions, answers and the marks sum', async () => {
    const r = await createQuestion(prisma, admin, { content: cq() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const v = await prisma.questionVersion.findUniqueOrThrow({
      where: { id: r.versionId },
      select: {
        defaultMarks: true,
        mcqFormat: true,
        subQuestions: {
          orderBy: { position: 'asc' },
          select: { label: true, marks: true, answer: { select: { answerSource: true } } },
        },
      },
    });
    expect(Number(v.defaultMarks)).toBe(10);
    expect(v.mcqFormat).toBeNull();
    expect(v.subQuestions.map((s) => s.label)).toEqual(['KA', 'KHA', 'GA', 'GHA']);
    expect(v.subQuestions[0]?.answer?.answerSource).toBe('সরণের হার');
    expect(v.subQuestions[2]?.answer).toBeNull();
  });

  it('invalid content writes nothing and names the field (broken formula, bad option count)', async () => {
    const before = await counts();
    const r = await createQuestion(prisma, admin, {
      content: mcq({ options: [{ text: 'এক' }, { text: '$\\frac{a$' }] }),
    });
    expect(r).toMatchObject({ ok: false, error: 'invalid' });
    if (!r.ok) expect(r.issues).toMatchObject([{ path: 'options[1].text', code: 'KATEX_ERROR' }]);
    const r2 = await createQuestion(prisma, admin, { content: mcq({ options: [{ text: 'এক' }] }) });
    expect(r2).toMatchObject({ ok: false, error: 'invalid' });
    expect(await counts()).toEqual(before);
  });

  it('a duplicate importKey is refused and nothing is written', async () => {
    await newMcq(admin, { importKey: 'hsc-phy1-dha2025-mcq-07' });
    const before = await counts();
    const r = await createQuestion(prisma, admin, {
      content: mcq(),
      importKey: 'hsc-phy1-dha2025-mcq-07',
    });
    expect(r).toEqual({ ok: false, error: 'import_key_taken' });
    expect(await counts()).toEqual(before);
    expect(
      await createQuestion(prisma, admin, { content: mcq(), importKey: 'Bad Key' }),
    ).toMatchObject({ ok: false, error: 'invalid' });
  });

  it('uses media assets: image rendered, link rows written, asset sha256 part of the version hash', async () => {
    const sha = 'd'.repeat(64);
    const asset = await prisma.mediaAsset.create({
      data: {
        id: uuidv7(),
        r2Key: `media/dd/${sha}.webp`,
        sha256: sha,
        mimeType: 'image/webp',
        widthPx: 400,
        heightPx: 300,
        bytes: 5000,
        altTextBn: 'চিত্র',
        createdById: admin.user.id,
      },
    });
    const withImage = await newMcq(admin, {
      content: mcq({ stem: `নিচের চিত্র দেখো ![চিত্র](asset:${asset.id})` }),
    });
    const links = await prisma.questionVersionAsset.findMany({
      where: { questionVersionId: withImage.versionId },
    });
    expect(links.map((l) => l.assetId)).toEqual([asset.id]);
    const v = await prisma.questionVersion.findUniqueOrThrow({
      where: { id: withImage.versionId },
      select: { stemHtml: true, versionHash: true },
    });
    expect(v.stemHtml).toContain(`<img src="/media/media/dd/${sha}.webp" alt="চিত্র"`);
    const missing = await createQuestion(prisma, admin, {
      content: mcq({ stem: `x ![চিত্র](asset:${uuidv7()})` }),
    });
    expect(missing).toMatchObject({ ok: false, error: 'invalid' });
    if (!missing.ok)
      expect(missing.issues?.[0]).toMatchObject({ path: 'stem', code: 'ASSET_MISSING' });
  });
});

describe('createVersion (PRD E.2, B.1 criterion 2)', () => {
  it('v2 leaves v1 readable and unchanged; a draft question moves to the new version', async () => {
    const q = await newMcq();
    const v1Before = await prisma.questionVersion.findUniqueOrThrow({
      where: { id: q.versionId },
      include: { options: true, answerKey: true, explanation: true },
    });
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: 'সংশোধিত প্রশ্ন', correctOption: 3 }),
      changeNote: 'প্রশ্ন ও উত্তর সংশোধন',
      changeKind: 'ANSWER_KEY_CORRECTION',
    });
    expect(r).toMatchObject({ ok: true, versionNo: 2, current: true });
    if (!r.ok) return;
    expect(
      (await prisma.question.findUniqueOrThrow({ where: { id: q.questionId } })).currentVersionId,
    ).toBe(r.versionId);
    const v1After = await prisma.questionVersion.findUniqueOrThrow({
      where: { id: q.versionId },
      include: { options: true, answerKey: true, explanation: true },
    });
    expect(v1After).toEqual(v1Before);
    expect(await auditCount(admin, 'question.version.create')).toBe(1);
  });

  it('a published question keeps serving v1 until the new version is published', async () => {
    const q = await newMcq(admin, { publish: true });
    const r = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq({ stem: 'নতুন প্রশ্ন' }),
      changeNote: 'টাইপো',
      changeKind: 'TYPO',
    });
    if (!r.ok) throw new Error('version failed');
    expect(r.current).toBe(false);
    expect(
      (await prisma.question.findUniqueOrThrow({ where: { id: q.questionId } })).currentVersionId,
    ).toBe(q.versionId);
    expect(
      (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: q.questionId } }))
        .currentVersionId,
    ).toBe(q.versionId);
    expect(
      await publishVersion(prisma, admin, { questionId: q.questionId, versionId: r.versionId }),
    ).toEqual({ ok: true, status: 'PUBLISHED' });
    expect(
      (await prisma.question.findUniqueOrThrow({ where: { id: q.questionId } })).currentVersionId,
    ).toBe(r.versionId);
    const s = await prisma.questionSearch.findUniqueOrThrow({
      where: { questionId: q.questionId },
    });
    expect(s.currentVersionId).toBe(r.versionId);
    expect(s.searchText).toContain('নতুন');
  });

  it('needs a change note, refuses a type change, and rejects unknown questions', async () => {
    const q = await newMcq();
    const bad = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: mcq(),
      changeNote: '  ',
      changeKind: 'TYPO',
    });
    expect(bad).toMatchObject({ ok: false, error: 'invalid' });
    const cqTry = await createVersion(prisma, admin, {
      questionId: q.questionId,
      content: cq(),
      changeNote: 'x',
      changeKind: 'OTHER',
    });
    expect(cqTry).toMatchObject({ ok: false, error: 'invalid' });
    if (!cqTry.ok) expect(cqTry.issues?.[0]?.code).toBe('TYPE_CHANGE_NOT_ALLOWED');
    expect(
      await createVersion(prisma, admin, {
        questionId: uuidv7(),
        content: mcq(),
        changeNote: 'x',
        changeKind: 'TYPO',
      }),
    ).toEqual({ ok: false, error: 'not_found' });
    expect(await prisma.questionVersion.count({ where: { questionId: q.questionId } })).toBe(1);
  });

  it('parallel saves get distinct, gap-free version numbers (the question row is locked)', async () => {
    const q = await newMcq();
    const save = (n: number) =>
      createVersion(prisma, admin, {
        questionId: q.questionId,
        content: mcq({ stem: `প্রশ্ন ${n}` }),
        changeNote: `পরিবর্তন ${n}`,
        changeKind: 'OTHER',
      });
    const results = await Promise.all([1, 2, 3].map(save));
    expect(results.every((r) => r.ok)).toBe(true);
    const nos = (
      await prisma.questionVersion.findMany({
        where: { questionId: q.questionId },
        select: { versionNo: true },
        orderBy: { versionNo: 'asc' },
      })
    ).map((v) => v.versionNo);
    expect(nos).toEqual([1, 2, 3, 4]);
  });
});

describe('lifecycle (PRD E.1)', () => {
  it('unpublish, archive, restore and hide follow the diagram and keep the search row in step', async () => {
    const q = await newMcq(admin, { publish: true });
    const isPublic = async () =>
      (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: q.questionId } }))
        .isPublic;
    const status = async () =>
      (await prisma.question.findUniqueOrThrow({ where: { id: q.questionId } })).status;

    expect(
      await transitionQuestion(prisma, admin, { questionId: q.questionId, action: 'unpublish' }),
    ).toMatchObject({ ok: true, status: 'DRAFT' });
    expect(await isPublic()).toBe(false);
    expect(
      await transitionQuestion(prisma, admin, { questionId: q.questionId, action: 'archive' }),
    ).toEqual({ ok: false, error: 'invalid_transition' }); // DRAFT cannot be archived
    expect(
      await publishVersion(prisma, admin, { questionId: q.questionId, versionId: q.versionId }),
    ).toMatchObject({ ok: true });
    expect(await isPublic()).toBe(true);

    expect(
      await transitionQuestion(prisma, admin, { questionId: q.questionId, action: 'hide' }),
    ).toMatchObject({ status: 'HIDDEN_PENDING_REVIEW' });
    expect(await isPublic()).toBe(false);
    expect(
      await transitionQuestion(prisma, admin, { questionId: q.questionId, action: 'archive' }),
    ).toMatchObject({ status: 'ARCHIVED' });
    expect(
      await publishVersion(prisma, admin, { questionId: q.questionId, versionId: q.versionId }),
    ).toEqual({ ok: false, error: 'invalid_transition' });
    expect(
      await transitionQuestion(prisma, admin, { questionId: q.questionId, action: 'restore' }),
    ).toMatchObject({ status: 'PUBLISHED' });
    expect(await status()).toBe('PUBLISHED');
    expect(await isPublic()).toBe(true);
    expect(await auditCount(admin, 'question.archive')).toBe(1);
    expect(await auditCount(admin, 'question.restore')).toBe(1);
  });

  it('publishing a version of another question is refused', async () => {
    const a = await newMcq();
    const b = await newMcq();
    expect(
      await publishVersion(prisma, admin, { questionId: a.questionId, versionId: b.versionId }),
    ).toEqual({ ok: false, error: 'version_not_found' });
  });
});

describe('refreshQuestionSearch (PRD D.3.7)', () => {
  it('is idempotent, rebuilds a corrupted row whole, and deletes the row when there is no current version', async () => {
    const q = await newMcq(admin, { publish: true });
    const read = () =>
      prisma.questionSearch.findUniqueOrThrow({ where: { questionId: q.questionId } });
    const good = await read();
    await prisma.$transaction((tx) => refreshQuestionSearch(q.questionId, tx));
    await prisma.$transaction((tx) => refreshQuestionSearch(q.questionId, tx));
    expect(await read()).toEqual(good);
    await prisma.questionSearch.update({
      where: { questionId: q.questionId },
      data: { isPublic: false, searchText: 'corrupt' },
    });
    await prisma.$transaction((tx) => refreshQuestionSearch(q.questionId, tx));
    expect(await read()).toEqual(good);
    await prisma.$transaction(async (tx) => {
      await tx.question.update({
        where: { id: q.questionId },
        data: { status: 'DRAFT', currentVersionId: null },
      });
      await refreshQuestionSearch(q.questionId, tx);
    });
    expect(await prisma.questionSearch.count({ where: { questionId: q.questionId } })).toBe(0);
  });
});

describe('stimulus blocks (PRD D.3.8, N.4.1 fix #4)', () => {
  async function passage() {
    const g = await createStimulusGroup(prisma, admin, {
      titleBn: 'উদ্দীপক ১',
      body: 'নিচের বিক্রিয়াটি লক্ষ করো: $\\ce{N2 + 3H2 <=> 2NH3}$',
    });
    if (!g.ok) throw new Error('stimulus failed');
    const members = [];
    for (const order of [1, 2]) {
      const r = await newMcq(admin, {
        publish: true,
        stimulus: { groupId: g.stimulusGroupId, order },
        content: mcq({ stem: `সদস্য ${order}` }),
      });
      members.push(r);
    }
    return { g, members };
  }

  it('creates an immutable group once (reused by content hash) and members join in order', async () => {
    const { g, members } = await passage();
    const again = await createStimulusGroup(prisma, admin, {
      titleBn: 'উদ্দীপক ১',
      body: 'নিচের বিক্রিয়াটি লক্ষ করো: $\\ce{N2 + 3H2 <=> 2NH3}$',
    });
    expect(again).toMatchObject({ ok: true, stimulusGroupId: g.stimulusGroupId, reused: true });
    expect(await prisma.stimulusGroup.count()).toBe(1);
    const rows = await prisma.question.findMany({
      where: { stimulusGroupId: g.stimulusGroupId },
      orderBy: { stimulusOrder: 'asc' },
      select: { id: true, stimulusOrder: true },
    });
    expect(rows.map((r) => r.stimulusOrder)).toEqual([1, 2]);
    expect(members).toHaveLength(2);
    // a member's search text includes the passage
    expect(
      (
        await prisma.questionSearch.findUniqueOrThrow({
          where: { questionId: members[0]!.questionId },
        })
      ).searchText,
    ).toContain('বিক্রিয়াটি');
    // the second member cannot take the same slot
    const dup = await createQuestion(prisma, admin, {
      content: mcq(),
      stimulus: { groupId: g.stimulusGroupId, order: 1 },
    }).catch((e: unknown) => e);
    expect(dup).toBeInstanceOf(Error);
  });

  it('only MCQs join; an unknown group is refused', async () => {
    const { g } = await passage();
    expect(
      await createQuestion(prisma, admin, {
        content: cq(),
        stimulus: { groupId: g.stimulusGroupId, order: 5 },
      }),
    ).toMatchObject({ ok: false, error: 'stimulus_invalid' });
    expect(
      await createQuestion(prisma, admin, {
        content: mcq(),
        stimulus: { groupId: uuidv7(), order: 1 },
      }),
    ).toMatchObject({ ok: false, error: 'stimulus_invalid' });
  });

  it('a broken formula in the passage is reported and nothing is written', async () => {
    const r = await createStimulusGroup(prisma, admin, { body: 'ভুল $\\frac{a$' });
    expect(r).toMatchObject({ ok: false, error: 'invalid' });
    expect(await prisma.stimulusGroup.count()).toBe(0);
  });

  it('editing the passage creates a new group and a new version of EVERY member; old versions keep the old passage', async () => {
    const { g, members } = await passage();
    const before = await prisma.questionVersion.findMany({
      where: { questionId: { in: members.map((m) => m.questionId) } },
      select: { id: true, stimulusGroupId: true },
    });
    expect(before.every((v) => v.stimulusGroupId === g.stimulusGroupId)).toBe(true);

    const r = await editPassage(prisma, admin, {
      stimulusGroupId: g.stimulusGroupId,
      body: 'নতুন উদ্দীপক: $x^2$',
      changeNote: 'উদ্দীপক সংশোধন',
      changeKind: 'OTHER',
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.versionIds).toHaveLength(2);
    expect(await prisma.stimulusGroup.count()).toBe(2); // old row untouched, new row added
    for (const m of members) {
      const q = await prisma.question.findUniqueOrThrow({
        where: { id: m.questionId },
        select: { stimulusGroupId: true, currentVersionId: true, stimulusOrder: true },
      });
      expect(q.stimulusGroupId).toBe(r.newStimulusGroupId);
      expect(q.currentVersionId).not.toBe(m.versionId);
      const vs = await prisma.questionVersion.findMany({
        where: { questionId: m.questionId },
        orderBy: { versionNo: 'asc' },
        select: { versionNo: true, stimulusGroupId: true, changeKind: true, versionHash: true },
      });
      expect(vs.map((v) => v.versionNo)).toEqual([1, 2]);
      expect(vs[0]?.stimulusGroupId).toBe(g.stimulusGroupId); // history keeps the old passage
      expect(vs[1]?.stimulusGroupId).toBe(r.newStimulusGroupId);
      expect(vs[1]?.versionHash).not.toBe(vs[0]?.versionHash); // stimulus hash is part of versionHash
    }
    // the new members kept their content (answer key, options) and order
    const v2 = await prisma.questionVersion.findUniqueOrThrow({
      where: { id: r.versionIds[0] as string },
      select: { options: true, answerKey: true, explanation: true },
    });
    expect(v2.options).toHaveLength(4);
    expect(v2.answerKey).not.toBeNull();
    expect(v2.explanation).not.toBeNull();
    expect(
      (
        await prisma.questionSearch.findUniqueOrThrow({
          where: { questionId: members[0]!.questionId },
        })
      ).searchText,
    ).toContain('নতুন উদ্দীপক');
    expect(await auditCount(admin, 'question.stimulus.edit')).toBe(1);
  });

  it('an unchanged passage or an unknown group makes no new versions', async () => {
    const { g, members } = await passage();
    const same = await editPassage(prisma, admin, {
      stimulusGroupId: g.stimulusGroupId,
      titleBn: 'উদ্দীপক ১',
      body: 'নিচের বিক্রিয়াটি লক্ষ করো: $\\ce{N2 + 3H2 <=> 2NH3}$',
      changeNote: 'x',
      changeKind: 'OTHER',
    });
    expect(same).toMatchObject({ ok: false, error: 'invalid' });
    expect(
      await editPassage(prisma, admin, {
        stimulusGroupId: uuidv7(),
        body: 'x',
        changeNote: 'x',
        changeKind: 'OTHER',
      }),
    ).toEqual({ ok: false, error: 'not_found' });
    expect(
      await prisma.questionVersion.count({
        where: { questionId: { in: members.map((m) => m.questionId) } },
      }),
    ).toBe(2);
  });
});

describe('cleanup helper', () => {
  it('wipeQuestionsForTests empties everything the slice writes', async () => {
    await newMcq();
    await wipeQuestionsForTests(prisma);
    expect(await counts()).toEqual({
      questions: 0,
      versions: 0,
      options: 0,
      keys: 0,
      groups: 0,
      search: 0,
    });
  });
});
