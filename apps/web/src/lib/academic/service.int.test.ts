import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests, type Role } from '@hsc/db';
import type { NodeFormValues } from '@/dto/admin/academic';
import { DomainError } from '@/lib/auth/errors';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { loadAcademicTree, loadExamBodies, loadGroupOptions } from './loaders';
import {
  createExamBody,
  createNode,
  examBodyImpact,
  nodeImpact,
  renameNode,
  reorderNodes,
  setExamBodyStatus,
  setNodeStatus,
  updateExamBody,
  updateNode,
  type AcademicActor,
} from './service';

const prisma = testPrisma();

const EMPTY: NodeFormValues = {
  nameBn: '',
  nameEn: '',
  code: '',
  slug: '',
  number: '',
  status: 'ACTIVE',
  effectiveFromYear: '',
  effectiveToYear: '',
  freePreviewPercent: '',
  groups: [],
};
const form = (o: Partial<NodeFormValues>): NodeFormValues => ({ ...EMPTY, ...o });

async function actorWith(roles: Role[]): Promise<AcademicActor> {
  const u = await makeUser(prisma, { roles });
  return { user: u, ipHash: null };
}

let admin: AcademicActor;

async function level() {
  const r = await createNode(prisma, admin, {
    parentId: null,
    kind: 'level',
    values: form({ nameBn: 'এইচএসসি', nameEn: 'HSC', code: 'HSC', slug: 'hsc' }),
  });
  expect(r).toEqual({ ok: true });
  return prisma.level.findFirstOrThrow({ where: { code: 'HSC' } });
}
async function chain() {
  const lvl = await level();
  const mk = async (parentId: string, kind: string, v: Partial<NodeFormValues>) => {
    const r = await createNode(prisma, admin, { parentId, kind, values: form(v) });
    expect(r, `${kind} ${JSON.stringify(v)}`).toEqual({ ok: true });
  };
  await mk(lvl.id, 'curriculum', {
    nameBn: 'সিলেবাস',
    nameEn: 'NCTB',
    code: 'NCTB_2013',
    effectiveFromYear: '2013',
  });
  const cv = await prisma.curriculumVersion.findFirstOrThrow();
  await mk(cv.id, 'subject', { nameBn: 'পদার্থ', nameEn: 'Physics', code: 'PHY', slug: 'physics' });
  const subject = await prisma.subject.findFirstOrThrow();
  await mk(subject.id, 'paper', { nameBn: '১ম', nameEn: '1st', number: '1', slug: '1st-paper' });
  await mk(subject.id, 'paper', { nameBn: '২য়', nameEn: '2nd', number: '2', slug: '2nd-paper' });
  const paper = await prisma.paper.findFirstOrThrow({ where: { paperNo: 1 } });
  for (const [n, slug] of [
    ['1', 'one'],
    ['2', 'two'],
    ['3', 'three'],
  ] as const)
    await mk(paper.id, 'chapter', { nameBn: `অধ্যায় ${n}`, nameEn: `Ch ${n}`, number: n, slug });
  const chapter = await prisma.chapter.findFirstOrThrow({ where: { chapterNo: 1 } });
  await mk(chapter.id, 'topic', { nameBn: 'টপিক', nameEn: 'Topic', slug: 'topic' });
  return { lvl, cv, subject, paper, chapter };
}

beforeEach(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  admin = await actorWith(['CONTENT_ADMIN']);
});
afterAll(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});

/** AuditLog is append-only and never wiped, so count only what this test's own actor wrote. */
const auditCount = (action: string) =>
  prisma.auditLog.count({ where: { action, actorId: admin.user.id } });

describe('authorization comes first (PRD L.10, B.1 #9)', () => {
  it.each([['CONTENT_EDITOR'], ['ADMIN'], ['STUDENT'], ['TEACHER']] as const)(
    '%s alone is refused before any data access',
    async (role) => {
      const actor = await actorWith([role]);
      const before = await prisma.level.count();
      await expect(
        createNode(prisma, actor, {
          parentId: null,
          kind: 'level',
          values: form({ nameBn: 'ক', nameEn: 'X', code: 'HSC', slug: 'x' }),
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(createExamBody(prisma, actor, { values: {} })).rejects.toBeInstanceOf(
        DomainError,
      );
      await expect(
        setExamBodyStatus(prisma, actor, { id: uuidv7(), status: 'HIDDEN' }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(
        nodeImpact(prisma, actor, { id: uuidv7(), kind: 'level' }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(await prisma.level.count()).toBe(before);
    },
  );
  it('Super Admin and Content Admin are allowed', async () => {
    const su = await actorWith(['SUPER_ADMIN']);
    expect(
      await createNode(prisma, su, {
        parentId: null,
        kind: 'level',
        values: form({ nameBn: 'ক', nameEn: 'X', code: 'SSC', slug: 'ssc' }),
      }),
    ).toEqual({ ok: true });
  });
});

describe('create', () => {
  it('builds Level > Curriculum > Subject > Paper > Chapter > Topic and writes one audit row per node in the same transaction', async () => {
    await chain();
    expect(await prisma.chapter.count()).toBe(3);
    expect(
      await prisma.chapter.findMany({
        orderBy: { sortOrder: 'asc' },
        select: { chapterNo: true, sortOrder: true },
      }),
    ).toEqual([
      { chapterNo: 1, sortOrder: 1 },
      { chapterNo: 2, sortOrder: 2 },
      { chapterNo: 3, sortOrder: 3 },
    ]);
    expect(await auditCount('academic.node.create')).toBe(1 + 1 + 1 + 2 + 3 + 1);
    const a = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'academic.node.create', entityType: 'Subject', actorId: admin.user.id },
    });
    expect(a).toMatchObject({ actorId: admin.user.id, actorRole: 'CONTENT_ADMIN' });
    expect(a.ipHash).toBeNull();
  });

  it('maps duplicates and rule violations to field errors, and a failed create leaves no audit row', async () => {
    const t = await chain();
    const audits = await auditCount('academic.node.create');
    const create = (parentId: string, kind: string, v: Partial<NodeFormValues>) =>
      createNode(prisma, admin, {
        parentId,
        kind,
        values: form({ nameBn: 'ক', nameEn: 'X', ...v }),
      });
    expect(await create(t.paper.id, 'chapter', { number: '9', slug: 'one' })).toEqual({
      ok: false,
      error: 'slug_taken',
      field: 'slug',
    });
    expect(await create(t.paper.id, 'chapter', { number: '1', slug: 'fresh' })).toEqual({
      ok: false,
      error: 'number_taken',
      field: 'number',
    });
    expect(await create(t.cv.id, 'subject', { code: 'PHY', slug: 'other' })).toEqual({
      ok: false,
      error: 'code_taken',
      field: 'code',
    });
    expect(await create(t.subject.id, 'paper', { number: '0', slug: 'single' })).toEqual({
      ok: false,
      error: 'single_paper_conflict',
      field: 'number',
    });
    expect(
      await create(t.lvl.id, 'curriculum', { code: 'NEXT', effectiveFromYear: '2030' }),
    ).toEqual({ ok: false, error: 'current_curriculum_exists', field: 'effectiveToYear' });
    expect(await create(t.cv.id, 'subject', { code: 'bad code', slug: 'ok-slug' })).toEqual({
      ok: false,
      error: 'invalid',
      field: 'code',
    });
    expect(await create(t.cv.id, 'subject', { code: 'OKAY', slug: 'Not Valid' })).toEqual({
      ok: false,
      error: 'invalid',
      field: 'slug',
    });
    expect(await create(t.cv.id, 'subject', { code: 'OKAY', slug: 'okay', nameBn: '' })).toEqual({
      ok: false,
      error: 'required',
      field: 'nameBn',
    });
    expect(await auditCount('academic.node.create')).toBe(audits);
  });

  it('refuses a parent that does not exist or the wrong shape of input', async () => {
    await level();
    expect(
      await createNode(prisma, admin, {
        parentId: uuidv7(),
        kind: 'curriculum',
        values: form({ nameBn: 'ক', nameEn: 'X', code: 'AB', effectiveFromYear: '2013' }),
      }),
    ).toEqual({ ok: false, error: 'generic' });
    expect(
      await createNode(prisma, admin, {
        parentId: 'not-a-uuid',
        kind: 'curriculum',
        values: form({}),
      }),
    ).toEqual({ ok: false, error: 'invalid' });
    expect(
      await createNode(prisma, admin, { parentId: null, kind: 'galaxy', values: form({}) }),
    ).toEqual({ ok: false, error: 'invalid' });
  });

  it('stores names as NFC', async () => {
    const decomposed = 'য়'.normalize('NFD'); // য + nukta
    await createNode(prisma, admin, {
      parentId: null,
      kind: 'level',
      values: form({ nameBn: decomposed, nameEn: 'X', code: 'HSC', slug: 'hsc' }),
    });
    const l = await prisma.level.findFirstOrThrow();
    expect(l.nameBn).toBe(decomposed.normalize('NFC'));
  });
});

describe('update, rename, status', () => {
  it('update changes names, status and subject groups but never the keys', async () => {
    const t = await chain();
    const group = await prisma.studyGroup.create({
      data: {
        id: uuidv7(),
        levelId: t.lvl.id,
        code: 'SCIENCE',
        nameBn: 'বিজ্ঞান',
        nameEn: 'Science',
      },
    });
    const r = await updateNode(prisma, admin, {
      id: t.subject.id,
      kind: 'subject',
      values: form({
        nameBn: 'নতুন',
        nameEn: 'Renamed',
        status: 'HIDDEN',
        code: 'HACKED',
        slug: 'hacked',
        groups: [{ groupId: group.id, isCompulsory: true }],
      }),
    });
    expect(r).toEqual({ ok: true });
    const s = await prisma.subject.findUniqueOrThrow({
      where: { id: t.subject.id },
      include: { groups: true },
    });
    expect(s).toMatchObject({
      nameBn: 'নতুন',
      nameEn: 'Renamed',
      status: 'HIDDEN',
      code: 'PHY',
      slug: 'physics',
    });
    expect(s.groups).toMatchObject([{ groupId: group.id, isCompulsory: true }]);
    // dropping the group removes the link
    await updateNode(prisma, admin, {
      id: t.subject.id,
      kind: 'subject',
      values: form({ nameBn: 'নতুন', nameEn: 'Renamed', groups: [] }),
    });
    expect(await prisma.subjectGroup.count()).toBe(0);
    const a = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'academic.node.update' },
      orderBy: { createdAt: 'asc' },
    });
    expect(a.before).toMatchObject({ nameEn: 'Physics', status: 'ACTIVE' });
    expect(a.after).toMatchObject({ nameEn: 'Renamed', status: 'HIDDEN' });
  });

  it('curriculum years: ending the current one lets another become current', async () => {
    const t = await chain();
    expect(
      await updateNode(prisma, admin, {
        id: t.cv.id,
        kind: 'curriculum',
        values: form({
          nameBn: 'ক',
          nameEn: 'X',
          effectiveFromYear: '2013',
          effectiveToYear: '2012',
        }),
      }),
    ).toEqual({ ok: false, error: 'invalid', field: 'effectiveToYear' });
    expect(
      await updateNode(prisma, admin, {
        id: t.cv.id,
        kind: 'curriculum',
        values: form({
          nameBn: 'ক',
          nameEn: 'X',
          effectiveFromYear: '2013',
          effectiveToYear: '2029',
        }),
      }),
    ).toEqual({ ok: true });
    expect(
      await createNode(prisma, admin, {
        parentId: t.lvl.id,
        kind: 'curriculum',
        values: form({ nameBn: 'ক', nameEn: 'N', code: 'NEXT', effectiveFromYear: '2030' }),
      }),
    ).toEqual({ ok: true });
  });

  it("a chapter's free preview percent is set at creation, edited, audited, and validated (P2-S10a)", async () => {
    const t = await chain();
    const base = { nameBn: 'ক', nameEn: 'X', slug: 'p', number: '7' };
    expect(
      await createNode(prisma, admin, {
        parentId: t.paper.id,
        kind: 'chapter',
        values: form({ ...base, freePreviewPercent: '40' }),
      }),
    ).toEqual({ ok: true });
    const created = await prisma.chapter.findFirstOrThrow({ where: { chapterNo: 7 } });
    expect(created.freePreviewPercent).toBe(40);
    // Chapters made before the feature have no value: they follow the global default.
    expect(t.chapter.freePreviewPercent).toBeNull();

    const edit = (freePreviewPercent: string) =>
      updateNode(prisma, admin, {
        id: created.id,
        kind: 'chapter',
        values: form({ nameBn: 'ক', nameEn: 'X', freePreviewPercent }),
      });
    expect(await edit('100')).toEqual({ ok: true });
    expect(
      (await prisma.chapter.findUniqueOrThrow({ where: { id: created.id } })).freePreviewPercent,
    ).toBe(100);
    expect(await edit('0')).toEqual({ ok: true });
    expect(
      (await prisma.chapter.findUniqueOrThrow({ where: { id: created.id } })).freePreviewPercent,
    ).toBe(0);
    expect(await edit('')).toEqual({ ok: true }); // blank = back to the default
    expect(
      (await prisma.chapter.findUniqueOrThrow({ where: { id: created.id } })).freePreviewPercent,
    ).toBeNull();

    for (const bad of ['101', '1000', '-5', '3.5', 'abc'])
      expect(await edit(bad), bad).toEqual({
        ok: false,
        error: 'invalid',
        field: 'freePreviewPercent',
      });
    expect(
      (await prisma.chapter.findUniqueOrThrow({ where: { id: created.id } })).freePreviewPercent,
    ).toBeNull();

    const audits = await prisma.auditLog.findMany({
      where: { action: 'academic.node.update', entityId: created.id, actorId: admin.user.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits[0]?.before).toMatchObject({ freePreviewPercent: 40 });
    expect(audits[0]?.after).toMatchObject({ freePreviewPercent: 100 });

    // Other kinds ignore the field; the tree DTO carries it for chapters only.
    expect(
      await updateNode(prisma, admin, {
        id: t.subject.id,
        kind: 'subject',
        values: form({ nameBn: 'পদার্থ', nameEn: 'Physics', freePreviewPercent: '55' }),
      }),
    ).toEqual({ ok: true });
    const tree = JSON.stringify(await loadAcademicTree(prisma));
    expect(tree).toContain('"freePreviewPercent":null');
    await updateNode(prisma, admin, {
      id: created.id,
      kind: 'chapter',
      values: form({ nameBn: 'ক', nameEn: 'X', freePreviewPercent: '35' }),
    });
    expect(JSON.stringify(await loadAcademicTree(prisma))).toContain('"freePreviewPercent":35');
  });

  it('rename is audited with before and after', async () => {
    const t = await chain();
    expect(
      await renameNode(prisma, admin, {
        id: t.chapter.id,
        kind: 'chapter',
        nameBn: 'গতিবিদ্যা',
        nameEn: 'Dynamics',
      }),
    ).toEqual({ ok: true });
    const a = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'academic.node.rename', actorId: admin.user.id },
    });
    expect(a.before).toMatchObject({ nameEn: 'Ch 1' });
    expect(a.after).toMatchObject({ nameEn: 'Dynamics' });
    expect(
      await renameNode(prisma, admin, {
        id: t.chapter.id,
        kind: 'chapter',
        nameBn: ' ',
        nameEn: 'x',
      }),
    ).toEqual({ ok: false, error: 'required', field: 'nameBn' });
  });

  it('archiving does NOT cascade; un-archiving is allowed and audited (Q5)', async () => {
    const t = await chain();
    expect(
      await setNodeStatus(prisma, admin, { id: t.subject.id, kind: 'subject', status: 'ARCHIVED' }),
    ).toEqual({ ok: true });
    expect(
      (await prisma.paper.findMany({ select: { status: true } })).every(
        (p) => p.status === 'ACTIVE',
      ),
    ).toBe(true);
    expect(
      (await prisma.chapter.findMany({ select: { status: true } })).every(
        (c) => c.status === 'ACTIVE',
      ),
    ).toBe(true);
    expect(
      await setNodeStatus(prisma, admin, { id: t.subject.id, kind: 'subject', status: 'ACTIVE' }),
    ).toEqual({ ok: true });
    const rows = await prisma.auditLog.findMany({
      where: { action: 'academic.node.status', actorId: admin.user.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(rows.map((r) => [r.before, r.after])).toEqual([
      [{ status: 'ACTIVE' }, { status: 'ARCHIVED' }],
      [{ status: 'ARCHIVED' }, { status: 'ACTIVE' }],
    ]);
    // same status again: no-op, no audit row
    await setNodeStatus(prisma, admin, { id: t.subject.id, kind: 'subject', status: 'ACTIVE' });
    expect(await auditCount('academic.node.status')).toBe(2);
  });
});

describe('reorder', () => {
  const chapterIds = async (paperId: string) =>
    (
      await prisma.chapter.findMany({
        where: { paperId },
        orderBy: { sortOrder: 'asc' },
        select: { id: true },
      })
    ).map((c) => c.id);

  it('applies a new order, renumbers 1..n and audits before/after', async () => {
    const t = await chain();
    const [a, b, c] = await chapterIds(t.paper.id);
    expect(
      await reorderNodes(prisma, admin, {
        parentId: t.paper.id,
        kind: 'chapter',
        orderedIds: [c, a, b],
      }),
    ).toEqual({ ok: true });
    expect(await chapterIds(t.paper.id)).toEqual([c, a, b]);
    expect(
      (
        await prisma.chapter.findMany({
          where: { paperId: t.paper.id },
          select: { sortOrder: true },
        })
      )
        .map((x) => x.sortOrder)
        .sort(),
    ).toEqual([1, 2, 3]);
    const au = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'academic.node.reorder', actorId: admin.user.id },
    });
    expect(au.before).toEqual({ order: [a, b, c] });
    expect(au.after).toEqual({ order: [c, a, b] });
  });

  it('refuses a stale or tampered list and changes nothing', async () => {
    const t = await chain();
    const [a, b, c] = await chapterIds(t.paper.id);
    for (const list of [
      [a, b],
      [a, b, c, uuidv7()],
      [a, a, b],
      [a, b, uuidv7()],
    ])
      expect(
        await reorderNodes(prisma, admin, {
          parentId: t.paper.id,
          kind: 'chapter',
          orderedIds: list,
        }),
      ).toEqual({ ok: false, error: 'generic' });
    expect(await chapterIds(t.paper.id)).toEqual([a, b, c]);
    expect(await auditCount('academic.node.reorder')).toBe(0);
  });

  it('curricula are chronological and cannot be reordered', async () => {
    const t = await chain();
    expect(
      await reorderNodes(prisma, admin, {
        parentId: t.lvl.id,
        kind: 'curriculum',
        orderedIds: [t.cv.id],
      }),
    ).toEqual({ ok: false, error: 'invalid' });
  });

  it('two concurrent reorders both finish and leave a consistent 1..n order', async () => {
    const t = await chain();
    const ids = await chapterIds(t.paper.id);
    const [x, y] = [[...ids].reverse(), [ids[1]!, ids[0]!, ids[2]!]];
    const results = await Promise.all([
      reorderNodes(prisma, admin, { parentId: t.paper.id, kind: 'chapter', orderedIds: x! }),
      reorderNodes(prisma, admin, { parentId: t.paper.id, kind: 'chapter', orderedIds: y! }),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    const final = await chapterIds(t.paper.id);
    expect([x!.join(), y!.join()]).toContain(final.join());
    expect(
      (
        await prisma.chapter.findMany({
          where: { paperId: t.paper.id },
          select: { sortOrder: true },
        })
      )
        .map((r) => r.sortOrder)
        .sort(),
    ).toEqual([1, 2, 3]);
  });
});

describe('impact (OV-02)', () => {
  it('counts every descendant; questions and exam sources are 0 until P1-S5', async () => {
    const t = await chain();
    expect(await nodeImpact(prisma, admin, { id: t.paper.id, kind: 'paper' })).toEqual({
      questionCount: 0,
      descendantCount: 4,
      sourceCount: 0,
    });
    expect((await nodeImpact(prisma, admin, { id: t.lvl.id, kind: 'level' })).descendantCount).toBe(
      1 + 1 + 2 + 3 + 1,
    );
    expect(
      (await nodeImpact(prisma, admin, { id: t.chapter.id, kind: 'chapter' })).descendantCount,
    ).toBe(1);
  });
});

describe('exam bodies and the ALL_BOARDS guard (Gate 1)', () => {
  const body = (code: string, slug: string, status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE') => ({
    type: 'EDUCATION_BOARD' as const,
    code,
    slug,
    nameBn: 'বোর্ড',
    nameEn: code,
    status,
  });

  it('creates a body (audited) and maps duplicate code and slug to field errors', async () => {
    expect(await createExamBody(prisma, admin, { values: body('DHA', 'dhaka') })).toEqual({
      ok: true,
    });
    expect(await createExamBody(prisma, admin, { values: body('DHA', 'other') })).toEqual({
      ok: false,
      error: 'code_taken',
      field: 'code',
    });
    expect(await createExamBody(prisma, admin, { values: body('XYZ', 'dhaka') })).toEqual({
      ok: false,
      error: 'slug_taken',
      field: 'slug',
    });
    expect(await createExamBody(prisma, admin, { values: body('bad', 'ok') })).toEqual({
      ok: false,
      error: 'invalid',
      field: 'code',
    });
    expect(await auditCount('examBody.create')).toBe(1);
  });

  it('ALL_BOARDS cannot be archived by any path; the regional boards can, and be restored', async () => {
    await createExamBody(prisma, admin, { values: body('ALL_BOARDS', 'all-boards') });
    await createExamBody(prisma, admin, { values: body('DHA', 'dhaka') });
    const all = await prisma.examBody.findFirstOrThrow({ where: { code: 'ALL_BOARDS' } });
    const dha = await prisma.examBody.findFirstOrThrow({ where: { code: 'DHA' } });
    const blocked = { ok: false, error: 'all_boards_protected' };
    expect(
      await setExamBodyStatus(prisma, admin, { id: all.id, status: 'ARCHIVED' }),
    ).toMatchObject(blocked);
    expect(
      await updateExamBody(prisma, admin, {
        id: all.id,
        values: body('ALL_BOARDS', 'all-boards', 'ARCHIVED'),
      }),
    ).toMatchObject(blocked);
    expect(
      await createExamBody(prisma, admin, {
        values: body('ALL_BOARDS', 'all-boards-2', 'ARCHIVED'),
      }),
    ).toMatchObject(blocked);
    expect((await prisma.examBody.findUniqueOrThrow({ where: { id: all.id } })).status).toBe(
      'ACTIVE',
    );

    expect(await setExamBodyStatus(prisma, admin, { id: dha.id, status: 'ARCHIVED' })).toEqual({
      ok: true,
    });
    expect(await setExamBodyStatus(prisma, admin, { id: dha.id, status: 'ACTIVE' })).toEqual({
      ok: true,
    });
    expect(await auditCount('examBody.status')).toBe(2);
  });

  it('update changes names and status only; type, code and slug stay', async () => {
    await createExamBody(prisma, admin, { values: body('DHA', 'dhaka') });
    const dha = await prisma.examBody.findFirstOrThrow();
    expect(
      await updateExamBody(prisma, admin, {
        id: dha.id,
        values: {
          type: 'UNIVERSITY',
          code: 'HACK',
          slug: 'hack',
          nameBn: 'নতুন',
          nameEn: 'Dhaka Board',
          status: 'HIDDEN',
        },
      }),
    ).toEqual({ ok: true });
    expect(await prisma.examBody.findUniqueOrThrow({ where: { id: dha.id } })).toMatchObject({
      type: 'EDUCATION_BOARD',
      code: 'DHA',
      slug: 'dhaka',
      nameEn: 'Dhaka Board',
      status: 'HIDDEN',
    });
    expect(await examBodyImpact(prisma, admin, { id: dha.id })).toEqual({
      questionCount: 0,
      descendantCount: 0,
      sourceCount: 0,
    });
  });
});

describe('loaders build DTOs with explicit selects', () => {
  it('returns the tree with slugs, numbers, group links and ordering, and flags ALL_BOARDS', async () => {
    const t = await chain();
    const group = await prisma.studyGroup.create({
      data: {
        id: uuidv7(),
        levelId: t.lvl.id,
        code: 'SCIENCE',
        nameBn: 'বিজ্ঞান',
        nameEn: 'Science',
      },
    });
    await updateNode(prisma, admin, {
      id: t.subject.id,
      kind: 'subject',
      values: form({
        nameBn: 'পদার্থ',
        nameEn: 'Physics',
        groups: [{ groupId: group.id, isCompulsory: true }],
      }),
    });
    const tree = await loadAcademicTree(prisma);
    const phy = tree[0]!.children[0]!.children[0]!;
    expect(phy).toMatchObject({
      kind: 'subject',
      code: 'PHY',
      slug: 'physics',
      groups: [{ groupId: group.id, isCompulsory: true }],
    });
    expect(phy.children.map((p) => [p.number, p.slug])).toEqual([
      [1, '1st-paper'],
      [2, '2nd-paper'],
    ]);
    expect(phy.children[0]!.children.map((c) => c.number)).toEqual([1, 2, 3]);
    expect(phy.children[0]!.children[0]!.children[0]).toMatchObject({
      kind: 'topic',
      slug: 'topic',
    });
    expect(await loadGroupOptions(prisma)).toMatchObject([{ code: 'SCIENCE' }]);

    await createExamBody(prisma, admin, {
      values: {
        type: 'EDUCATION_BOARD',
        code: 'ALL_BOARDS',
        slug: 'all-boards',
        nameBn: 'সকল বোর্ড',
        nameEn: 'All Boards',
        status: 'ACTIVE',
      },
    });
    await createExamBody(prisma, admin, {
      values: {
        type: 'EDUCATION_BOARD',
        code: 'DHA',
        slug: 'dhaka',
        nameBn: 'ঢাকা',
        nameEn: 'Dhaka',
        status: 'ACTIVE',
      },
    });
    const bodies = await loadExamBodies(prisma);
    expect(Object.fromEntries(bodies.map((b) => [b.code, b.archiveBlocked]))).toEqual({
      ALL_BOARDS: true,
      DHA: false,
    });
    expect(JSON.stringify(bodies)).not.toContain('createdAt');
  });
});
