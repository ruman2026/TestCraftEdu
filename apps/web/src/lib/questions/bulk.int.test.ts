import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { wipeAcademicForTests } from '@hsc/db';
import { DomainError } from '@/lib/auth/errors';
import { testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { actorWith, adminTree, mcq, newQuestion, type AdminTree } from './admin-test-world';
import { listRecentBulkActions, runBulkAction, undoBulkAction } from './bulk';
import { addMapping } from './mappings';
import { transitionQuestion, type QuestionActor } from './service';

// P2-S9a bulk actions + 24-hour undo (PRD J.5, D.9 BulkAction) against a real PostgreSQL.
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

const mk = async (n: number, opts: { publish?: boolean; actor?: QuestionActor } = {}) => {
  const out = [];
  for (let i = 0; i < n; i++)
    out.push(
      await newQuestion(opts.actor ?? admin, mcq({ stem: `প্রশ্ন নম্বর ${i + 1} ${Math.random()}` }), {
        publish: opts.publish ?? false,
      }),
    );
  return out;
};
const status = async (id: string) =>
  (await prisma.question.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;
const searchPublic = async (id: string) =>
  (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: id } })).isPublic;

describe('bulk publish / unpublish / archive', () => {
  it('publishes drafts, refreshes search rows, records one BulkAction with inverse, audits, and the actor can undo', async () => {
    const qs = await mk(3);
    const r = await runBulkAction(prisma, editor, {
      kind: 'PUBLISH',
      publicCodes: qs.map((q) => q.publicCode),
    });
    expect(r).toMatchObject({ ok: true, changed: 3, skipped: [], publicChanged: true });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    for (const q of qs) {
      expect(await status(q.questionId)).toBe('PUBLISHED');
      expect(await searchPublic(q.questionId)).toBe(true);
    }
    const row = await prisma.bulkAction.findUniqueOrThrow({ where: { id: r.bulkActionId } });
    expect(row.targetIds).toHaveLength(3);
    expect(row.undoneAt).toBeNull();
    expect(
      await prisma.auditLog.count({ where: { action: 'bulk.run', entityId: r.bulkActionId } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { action: 'question.publish', entityId: { in: qs.map((q) => q.questionId) } },
      }),
    ).toBe(3);

    const u = await undoBulkAction(prisma, editor, { bulkActionId: r.bulkActionId });
    expect(u).toMatchObject({ ok: true, restored: 3, skipped: [] });
    for (const q of qs) {
      expect(await status(q.questionId)).toBe('DRAFT');
      expect(await searchPublic(q.questionId)).toBe(false);
    }
    expect(
      (await prisma.bulkAction.findUniqueOrThrow({ where: { id: r.bulkActionId } })).undoneAt,
    ).not.toBeNull();
    expect(await undoBulkAction(prisma, editor, { bulkActionId: r.bulkActionId })).toMatchObject({
      ok: false,
      error: 'already_undone',
    });
  });

  it('skips what cannot take the action (already published, not found) and says why', async () => {
    const [draft, live] = [(await mk(1))[0]!, (await mk(1, { publish: true }))[0]!];
    const r = await runBulkAction(prisma, admin, {
      kind: 'PUBLISH',
      publicCodes: [draft.publicCode, live.publicCode, 'QAAAAAA'],
    });
    expect(r).toMatchObject({ ok: true, changed: 1 });
    if (!r.ok) throw new Error('unreachable');
    expect(r.skipped).toEqual(
      expect.arrayContaining([
        { publicCode: live.publicCode, reason: 'invalid_transition' },
        { publicCode: 'QAAAAAA', reason: 'not_found' },
      ]),
    );
  });

  it('archives and undo restores the EXACT prior status, including HIDDEN_PENDING_REVIEW (never republishes a hidden question)', async () => {
    const [pub, hid] = await mk(2, { publish: true });
    await transitionQuestion(prisma, admin, { questionId: hid!.questionId, action: 'hide' });
    expect(await status(hid!.questionId)).toBe('HIDDEN_PENDING_REVIEW');
    const r = await runBulkAction(prisma, admin, {
      kind: 'ARCHIVE',
      publicCodes: [pub!.publicCode, hid!.publicCode],
    });
    expect(r).toMatchObject({ ok: true });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    expect(await status(pub!.questionId)).toBe('ARCHIVED');
    const u = await undoBulkAction(prisma, admin, { bulkActionId: r.bulkActionId });
    expect(u).toMatchObject({ ok: true });
    expect(await status(pub!.questionId)).toBe('PUBLISHED');
    expect(await status(hid!.questionId)).toBe('HIDDEN_PENDING_REVIEW');
    expect(await searchPublic(hid!.questionId)).toBe(false);
  });

  it('unpublish moves PUBLISHED back to DRAFT and the search row stops being public', async () => {
    const [a] = await mk(1, { publish: true });
    const r = await runBulkAction(prisma, admin, {
      kind: 'UNPUBLISH',
      publicCodes: [a!.publicCode],
    });
    expect(r).toMatchObject({ ok: true, changed: 1 });
    expect(await status(a!.questionId)).toBe('DRAFT');
    expect(await searchPublic(a!.questionId)).toBe(false);
  });

  it('undo is refused after 24 hours (expired) and nothing changes', async () => {
    const [a] = await mk(1);
    const r = await runBulkAction(prisma, admin, { kind: 'PUBLISH', publicCodes: [a!.publicCode] });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    const inWindow = new Date(Date.now() + 23 * 3600_000);
    const late = new Date(Date.now() + 25 * 3600_000);
    expect(
      await undoBulkAction(prisma, admin, { bulkActionId: r.bulkActionId }, late),
    ).toMatchObject({
      ok: false,
      error: 'expired',
    });
    expect(await status(a!.questionId)).toBe('PUBLISHED');
    expect(
      await undoBulkAction(prisma, admin, { bulkActionId: r.bulkActionId }, inWindow),
    ).toMatchObject({
      ok: true,
      restored: 1,
    });
  });

  it('undo skips a question edited since (changed_since) instead of overwriting', async () => {
    const [a, b] = await mk(2);
    const r = await runBulkAction(prisma, admin, {
      kind: 'PUBLISH',
      publicCodes: [a!.publicCode, b!.publicCode],
    });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    await transitionQuestion(prisma, admin, { questionId: b!.questionId, action: 'archive' });
    const u = await undoBulkAction(prisma, admin, { bulkActionId: r.bulkActionId });
    expect(u).toMatchObject({ ok: true, restored: 1 });
    if (!u.ok) throw new Error('unreachable');
    expect(u.skipped).toEqual([{ publicCode: b!.publicCode, reason: 'changed_since' }]);
    expect(await status(a!.questionId)).toBe('DRAFT');
    expect(await status(b!.questionId)).toBe('ARCHIVED');
  });

  it('a member cannot undo someone else’s action; the Content Admin tier can', async () => {
    const [a] = await mk(1);
    const r = await runBulkAction(prisma, editor, {
      kind: 'PUBLISH',
      publicCodes: [a!.publicCode],
    });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    const other = await actorWith(['CONTENT_EDITOR']);
    await expect(
      undoBulkAction(prisma, other, { bulkActionId: r.bulkActionId }),
    ).rejects.toBeInstanceOf(DomainError);
    expect(await status(a!.questionId)).toBe('PUBLISHED');
    expect(await undoBulkAction(prisma, admin, { bulkActionId: r.bulkActionId })).toMatchObject({
      ok: true,
    });
  });

  it('rejects more than 100 questions and unknown fields; writes nothing', async () => {
    const codes = Array.from({ length: 101 }, () => 'QAAAAAA');
    expect(
      await runBulkAction(prisma, admin, { kind: 'PUBLISH', publicCodes: codes }),
    ).toMatchObject({
      ok: false,
      error: 'invalid',
    });
    expect(
      await runBulkAction(prisma, admin, { kind: 'PUBLISH', publicCodes: ['QAAAAAA'], extra: 1 }),
    ).toMatchObject({ ok: false, error: 'invalid' });
    expect(await prisma.bulkAction.count()).toBe(0);
  });

  it('a non-staff actor and the payments Admin are refused before any data access', async () => {
    const [a] = await mk(1);
    for (const roles of [['STUDENT'], ['ADMIN']] as const) {
      const other = await actorWith([...roles]);
      await expect(
        runBulkAction(prisma, other, { kind: 'PUBLISH', publicCodes: [a!.publicCode] }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(await status(a!.questionId)).toBe('DRAFT');
  });
});

describe('bulk map chapter / set rights', () => {
  it('adds a chapter to each question, skips ones that already have it, and undo restores the previous mappings', async () => {
    const [a, b] = await mk(2);
    await addMapping(prisma, admin, {
      questionId: b!.questionId,
      chapterId: t.phy.ch1.id,
      source: 'EDITOR',
    });
    const r = await runBulkAction(prisma, editor, {
      kind: 'MAP_CHAPTER',
      publicCodes: [a!.publicCode, b!.publicCode],
      chapterId: t.phy.ch1.id,
      mode: 'add',
    });
    expect(r).toMatchObject({ ok: true, changed: 1 });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    expect(r.skipped).toEqual([{ publicCode: b!.publicCode, reason: 'mapping_exists' }]);
    const maps = (id: string) =>
      prisma.questionAcademicMapping.findMany({ where: { questionId: id } });
    expect(await maps(a!.questionId)).toHaveLength(1);
    expect(
      (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: a!.questionId } }))
        .chapterIds,
    ).toEqual([t.phy.ch1.id]);

    expect(await undoBulkAction(prisma, editor, { bulkActionId: r.bulkActionId })).toMatchObject({
      ok: true,
      restored: 1,
    });
    expect(await maps(a!.questionId)).toHaveLength(0);
    expect(await maps(b!.questionId)).toHaveLength(1); // untouched by the action and by undo
    expect(
      (await prisma.questionSearch.findUniqueOrThrow({ where: { questionId: a!.questionId } }))
        .chapterIds,
    ).toEqual([]);
  });

  it('replace mode swaps the classification and undo puts the old chapter back as primary', async () => {
    const [a] = await mk(1);
    await addMapping(prisma, admin, {
      questionId: a!.questionId,
      chapterId: t.phy.ch1.id,
      source: 'EDITOR',
    });
    const r = await runBulkAction(prisma, admin, {
      kind: 'MAP_CHAPTER',
      publicCodes: [a!.publicCode],
      chapterId: t.phy.ch2.id,
      mode: 'replace',
    });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    const now = await prisma.questionAcademicMapping.findMany({
      where: { questionId: a!.questionId },
    });
    expect(now.map((m) => m.chapterId)).toEqual([t.phy.ch2.id]);
    await undoBulkAction(prisma, admin, { bulkActionId: r.bulkActionId });
    const back = await prisma.questionAcademicMapping.findMany({
      where: { questionId: a!.questionId },
    });
    expect(back).toMatchObject([{ chapterId: t.phy.ch1.id, isPrimary: true }]);
  });

  it('sets rights and source (never a gate) and undo restores them; no public change is reported', async () => {
    const [a] = await mk(1, { publish: true });
    const prior = await prisma.question.findUniqueOrThrow({ where: { id: a!.questionId } });
    const r = await runBulkAction(prisma, admin, {
      kind: 'SET_RIGHTS',
      publicCodes: [a!.publicCode],
      rightsStatus: 'THIRD_PARTY_UNLICENSED',
      sourceType: 'GUIDE_BOOK',
    });
    expect(r).toMatchObject({ ok: true, changed: 1, publicChanged: false });
    if (!r.ok || !r.bulkActionId) throw new Error('unreachable');
    expect(await prisma.question.findUniqueOrThrow({ where: { id: a!.questionId } })).toMatchObject(
      {
        rightsStatus: 'THIRD_PARTY_UNLICENSED',
        sourceType: 'GUIDE_BOOK',
        status: 'PUBLISHED',
      },
    );
    await undoBulkAction(prisma, admin, { bulkActionId: r.bulkActionId });
    expect(await prisma.question.findUniqueOrThrow({ where: { id: a!.questionId } })).toMatchObject(
      {
        rightsStatus: prior.rightsStatus,
        sourceType: prior.sourceType,
      },
    );
  });
});

describe('Content Editor scoping (EditorSubjectAssignment)', () => {
  it('one question outside the editor’s subjects refuses the WHOLE batch (nothing half-done)', async () => {
    const chemEditor = await actorWith(['CONTENT_EDITOR'], [t.che.subject.id]);
    const [mine, theirs] = await mk(2);
    await addMapping(prisma, admin, {
      questionId: mine!.questionId,
      chapterId: t.che.ch1.id,
      source: 'EDITOR',
    });
    await addMapping(prisma, admin, {
      questionId: theirs!.questionId,
      chapterId: t.phy.ch1.id,
      source: 'EDITOR',
    });
    await expect(
      runBulkAction(prisma, chemEditor, {
        kind: 'PUBLISH',
        publicCodes: [mine!.publicCode, theirs!.publicCode],
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await status(mine!.questionId)).toBe('DRAFT');
    expect(await status(theirs!.questionId)).toBe('DRAFT');
    expect(await prisma.bulkAction.count()).toBe(0);
    // Within their subject it works, and they cannot map into another subject.
    expect(
      await runBulkAction(prisma, chemEditor, { kind: 'PUBLISH', publicCodes: [mine!.publicCode] }),
    ).toMatchObject({ ok: true, changed: 1 });
    await expect(
      runBulkAction(prisma, chemEditor, {
        kind: 'MAP_CHAPTER',
        publicCodes: [mine!.publicCode],
        chapterId: t.phy.ch1.id,
        mode: 'add',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('unusable chapter is reported, not applied', async () => {
    const [a] = await mk(1);
    const r = await runBulkAction(prisma, admin, {
      kind: 'MAP_CHAPTER',
      publicCodes: [a!.publicCode],
      chapterId: '01a2b115-ba08-72b1-876c-5bb66bcd73cf',
      mode: 'add',
    });
    expect(r).toMatchObject({ ok: false, error: 'chapter_unusable' });
  });
});

describe('ADM-13 list (last 24 hours)', () => {
  it('a member sees their own actions, the Content Admin tier sees all; old and undone ones are flagged', async () => {
    const [a, b] = await mk(2);
    const mine = await runBulkAction(prisma, editor, {
      kind: 'PUBLISH',
      publicCodes: [a!.publicCode],
    });
    const theirs = await runBulkAction(prisma, admin, {
      kind: 'PUBLISH',
      publicCodes: [b!.publicCode],
    });
    if (!mine.ok || !theirs.ok) throw new Error('unreachable');
    const mineRows = await listRecentBulkActions(prisma, editor);
    expect(mineRows.map((r) => r.id)).toEqual([mine.bulkActionId]);
    expect(mineRows[0]).toMatchObject({ mine: true, canUndo: true, count: 1, undone: false });
    const all = await listRecentBulkActions(prisma, admin);
    expect(all).toHaveLength(2);
    await undoBulkAction(prisma, editor, { bulkActionId: mine.bulkActionId! });
    const after = await listRecentBulkActions(prisma, admin);
    expect(after.find((r) => r.id === mine.bulkActionId)).toMatchObject({
      undone: true,
      canUndo: false,
    });
    expect(
      await listRecentBulkActions(prisma, admin, { now: new Date(Date.now() + 25 * 3600_000) }),
    ).toEqual([]);
  });
});
