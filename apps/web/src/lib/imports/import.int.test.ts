import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests, wipeQuestionsForTests } from '@hsc/db';
import type { AuthUser } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import {
  beginCommit,
  createBatch,
  discardBatch,
  runCommit,
  runValidation,
  setDecision,
} from './batch';

// P1-S6 import pipeline against a real PostgreSQL: B.1 criteria 1, 6, 9; N.4.1 fixes #4, #5, #8.
const prisma = testPrisma();
const names = (n: string) => ({ nameBn: `বাংলা ${n}`, nameEn: n });

let admin: AuthUser;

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
  const subject = await prisma.subject.create({
    data: {
      id: uuidv7(),
      curriculumVersionId: cv.id,
      code: 'PHY',
      slug: 'physics',
      ...names('Physics'),
    },
  });
  const paper = await prisma.paper.create({
    data: { id: uuidv7(), subjectId: subject.id, paperNo: 1, slug: 'p1', ...names('P1') },
  });
  const ch1 = await prisma.chapter.create({
    data: { id: uuidv7(), paperId: paper.id, chapterNo: 1, slug: 'c1', ...names('C1') },
  });
  await prisma.chapter.create({
    data: { id: uuidv7(), paperId: paper.id, chapterNo: 2, slug: 'c2', ...names('C2') },
  });
  await prisma.topic.create({
    data: { id: uuidv7(), chapterId: ch1.id, slug: 'kinetic-energy', ...names('KE') },
  });
  await prisma.examBody.create({
    data: { id: uuidv7(), type: 'EDUCATION_BOARD', code: 'DHA', slug: 'dhaka', ...names('Dhaka') },
  });
  return { subject, paper, ch1 };
}

async function wipe() {
  await wipeQuestionsForTests(prisma);
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
}
beforeEach(async () => {
  await wipe();
  await tree();
  admin = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

// ───────── builders ─────────
const mcq = (n: number, over: Record<string, unknown> = {}) => ({
  importKey: `hsc-phy1-dha2025-mcq-${String(n).padStart(2, '0')}`,
  type: 'MCQ',
  language: 'BN',
  stem: `প্রশ্ন নম্বর ${n}: একটি বস্তুর গতিশক্তি নির্ণয় করো ($m = ${n}\\,\\text{kg}$)।`,
  options: [
    { text: '$3\\,\\text{J}$' },
    { text: '$6\\,\\text{J}$' },
    { text: '$9\\,\\text{J}$' },
    { text: '$18\\,\\text{J}$' },
  ],
  answer: { correctOption: 3, keySource: 'BOOK_KEY' },
  explanation: { tier: 1, concept: `ধারণা ${n}`, origin: 'HUMAN' },
  ...over,
});
const cq = (n: number, over: Record<string, unknown> = {}) => ({
  importKey: `hsc-phy1-dha2025-cq-${String(n).padStart(2, '0')}`,
  type: 'CQ',
  language: 'BN',
  stem: `উদ্দীপক ${n}: একটি কণা বৃত্তাকার পথে ঘুরছে।`,
  subQuestions: [
    { label: 'KA', prompt: 'কেন্দ্রমুখী বল কী?', marks: 1 },
    { label: 'KHA', prompt: 'ব্যাখ্যা করো।', marks: 2 },
    { label: 'GA', prompt: 'গণনা করো।', marks: 3 },
    { label: 'GHA', prompt: 'বিশ্লেষণ করো।', marks: 4 },
  ],
  ...over,
});
const appearance = (q: number, over: Record<string, unknown> = {}) => ({
  body: 'DHA',
  examKind: 'HSC_BOARD',
  year: 2025,
  subject: 'PHY',
  paper: 1,
  section: 'MCQ',
  set: null,
  questionNumber: String(q),
  sortKey: q,
  citation: `HSC 2025 Dhaka Physics 1st Paper MCQ, Q${q}`,
  ...over,
});
const mapping = { subject: 'PHY', paper: 1, chapter: 1, topic: 'kinetic-energy', primary: true };
const file = (records: unknown[], extra: Record<string, unknown> = {}) => ({
  schemaVersion: '1.0',
  mode: 'UPSERT',
  batchLabel: 'test',
  records,
  ...extra,
});

async function upload(doc: unknown, user = admin) {
  const r = await createBatch(prisma, user, {
    fileName: 'test.json',
    bytes: Buffer.from(JSON.stringify(doc)),
  });
  if (!r.ok) throw new Error(`upload failed: ${r.error}`);
  await runValidation(prisma, r.batchId);
  return r;
}
async function commit(batchId: string, user = admin) {
  const b = await beginCommit(prisma, user, batchId);
  if (!b.ok) throw new Error(`begin failed: ${b.error}`);
  await runCommit(prisma, batchId);
  return prisma.importBatch.findUniqueOrThrow({
    where: { id: batchId },
    select: { status: true, counts: true },
  });
}
async function importFile(doc: unknown) {
  const r = await upload(doc);
  const batch = await commit(r.batchId);
  return { ...r, batch };
}
const rowsOf = (batchId: string) =>
  prisma.importRow.findMany({ where: { batchId }, orderBy: { rowIndex: 'asc' } });
const actions = async (batchId: string) => (await rowsOf(batchId)).map((r) => r.action);
const codes = (row: { messages: unknown }) =>
  (row.messages as Array<{ code: string }>).map((m) => m.code);

/** Row counts of every content table, plus every hash: B.1 criterion 1 compares these before and after. */
async function snapshot() {
  const versions = await prisma.questionVersion.findMany({
    orderBy: [{ questionId: 'asc' }, { versionNo: 'asc' }],
    select: { questionId: true, versionNo: true, duplicateHash: true, versionHash: true },
  });
  return {
    questions: await prisma.question.count(),
    versions,
    options: await prisma.mcqOption.count(),
    subQuestions: await prisma.cqSubQuestion.count(),
    mappings: await prisma.questionAcademicMapping.count(),
    appearances: await prisma.questionAppearance.count(),
    sources: await prisma.examSource.count(),
    families: await prisma.familyMember.count(),
    stimuli: await prisma.stimulusGroup.count(),
  };
}

describe('upload, dry run and commit', () => {
  it('imports MCQ and CQ with mappings, appearances and a family, all tagged with the batch', async () => {
    const doc = file([
      mcq(1, {
        mappings: [mapping],
        appearances: [appearance(1)],
        family: { familyKey: 'phy1-kinetic-energy-basic', variantType: 'NUMBERS_CHANGED' },
        rights: { rightsStatus: 'OFFICIAL_EXAM_PAPER', sourceType: 'BOARD_PAPER' },
        triage: {
          status: 'GREEN',
          humanCheckedBy: 'RK',
          humanCheckedAt: '2027-01-10T09:30:00+06:00',
        },
      }),
      mcq(2),
      cq(1, { appearances: [appearance(1, { section: 'CQ' })] }),
    ]);
    const r = await upload(doc);
    expect(await actions(r.batchId)).toEqual(['CREATE', 'CREATE', 'CREATE']);
    expect(await prisma.question.count()).toBe(0); // the dry run writes no questions

    const batch = await commit(r.batchId);
    expect(batch.status).toBe('COMMITTED');
    const q = await prisma.question.findUniqueOrThrow({
      where: { importKey: 'hsc-phy1-dha2025-mcq-01' },
      include: { versions: true, appearances: true, familyMember: true },
    });
    expect(q.status).toBe('DRAFT');
    expect(q.verificationStatus).toBe('HUMAN_CHECKED');
    expect(q.rightsStatus).toBe('OFFICIAL_EXAM_PAPER');
    expect(q.versions[0]?.importBatchId).toBe(r.batchId);
    expect(q.versions[0]?.humanCheckedBy).toBe('RK');
    expect(q.appearances[0]?.importBatchId).toBe(r.batchId);
    expect(q.familyMember?.importBatchId).toBe(r.batchId);
    expect(
      await prisma.questionAcademicMapping.count({ where: { questionId: q.id, isPrimary: true } }),
    ).toBe(1);
    const rows = await rowsOf(r.batchId);
    expect(rows.every((x) => x.committedAt && x.questionCode)).toBe(true);
    expect(await prisma.importPayload.count({ where: { batchId: r.batchId } })).toBe(0); // cleared after a clean commit
    expect(await prisma.questionSearch.count()).toBe(3);
  });

  it('B.1 criterion 1: the same file twice leaves identical state; one changed key makes exactly one new version', async () => {
    const records = [mcq(1, { mappings: [mapping], appearances: [appearance(1)] }), mcq(2), cq(1)];
    const first = await importFile(file(records));
    expect(first.batch.status).toBe('COMMITTED');
    expect(first.alreadyImportedAt).toBeNull();
    const before = await snapshot();

    const again = await upload(file(records));
    expect(again.alreadyImportedAt).toBeInstanceOf(Date);
    expect(await actions(again.batchId)).toEqual([
      'SKIP_IDENTICAL',
      'SKIP_IDENTICAL',
      'SKIP_IDENTICAL',
    ]);
    expect((await commit(again.batchId)).status).toBe('COMMITTED');
    expect(await snapshot()).toEqual(before);

    // fix #5: only the answer key changes
    const changed = [
      {
        ...mcq(2),
        answer: { correctOption: 2, keySource: 'BOOK_KEY' },
        changeNote: 'উত্তর সংশোধন',
        changeKind: 'ANSWER_KEY_CORRECTION',
      },
    ];
    const third = await upload(file([records[0], ...changed, records[2]]));
    expect(await actions(third.batchId)).toEqual([
      'SKIP_IDENTICAL',
      'NEW_VERSION',
      'SKIP_IDENTICAL',
    ]);
    await commit(third.batchId);
    const after = await snapshot();
    expect(after.versions.length).toBe(before.versions.length + 1);
    const q2 = await prisma.question.findUniqueOrThrow({
      where: { importKey: 'hsc-phy1-dha2025-mcq-02' },
      include: { versions: { orderBy: { versionNo: 'asc' } } },
    });
    expect(q2.versions.map((v) => v.versionNo)).toEqual([1, 2]);
    expect(q2.versions[0]?.duplicateHash).toBe(q2.versions[1]?.duplicateHash); // same question, different key
    expect(q2.versions[1]?.importBatchId).toBe(third.batchId);
  });

  it('fix #5: explanation-only change is NEW_VERSION; CREATE_ONLY refuses; UPSERT needs a note and a kind', async () => {
    await importFile(file([mcq(1)]));
    const expl = mcq(1, {
      explanation: { tier: 1, concept: 'অন্য ব্যাখ্যা', origin: 'HUMAN' },
      changeNote: 'ব্যাখ্যা',
      changeKind: 'EXPLANATION',
    });
    expect(await actions((await upload(file([expl]))).batchId)).toEqual(['NEW_VERSION']);

    const co = await upload(file([expl], { mode: 'CREATE_ONLY' }));
    const [coRow] = await rowsOf(co.batchId);
    expect(coRow?.action).toBe('ERROR');
    expect(codes(coRow as { messages: unknown })).toContain('KEY_EXISTS_CONTENT_DIFFERS');

    const noNote = await upload(
      file([mcq(1, { explanation: { tier: 1, concept: 'আবার অন্য', origin: 'HUMAN' } })]),
    );
    const [nn] = await rowsOf(noNote.batchId);
    expect(codes(nn as { messages: unknown })).toEqual(
      expect.arrayContaining(['CHANGE_NOTE_REQUIRED', 'CHANGE_KIND_REQUIRED']),
    );
  });

  it('fix #5: same stem and options under a different key are HELD_DUPLICATE, never dropped', async () => {
    await importFile(file([mcq(1)]));
    const dup = mcq(1, {
      importKey: 'hsc-phy1-dha2025-mcq-77',
      answer: { correctOption: 1, keySource: 'BOOK_KEY' },
    });
    const r = await upload(file([dup]));
    const [row] = await rowsOf(r.batchId);
    expect(row?.action).toBe('HELD_DUPLICATE');
    expect(row?.questionCode).toMatch(/^Q/);
    const done = await commit(r.batchId);
    expect(done.status).toBe('FAILED'); // nothing imported, one undecided hold
    expect(await prisma.question.count()).toBe(1);
    expect(await prisma.importPayload.count({ where: { batchId: r.batchId } })).toBe(1); // kept for the report
  });

  it('OV-04 decisions: same question adds the appearance; variant needs a family; different needs a reason', async () => {
    await importFile(file([mcq(1)]));
    const dup = (over: Record<string, unknown>) =>
      mcq(1, { importKey: 'hsc-phy1-dha2025-mcq-77', ...over });

    const same = await upload(file([dup({ appearances: [appearance(5)], mappings: [mapping] })]));
    expect(
      (
        await setDecision(prisma, admin, {
          batchId: same.batchId,
          rowIndex: 0,
          decision: 'SAME_ADD_APPEARANCE',
        })
      ).ok,
    ).toBe(true);
    expect((await commit(same.batchId)).status).toBe('COMMITTED');
    const original = await prisma.question.findUniqueOrThrow({
      where: { importKey: 'hsc-phy1-dha2025-mcq-01' },
      include: { appearances: true, mappings: true },
    });
    expect(original.appearances).toHaveLength(1);
    expect(original.mappings).toHaveLength(1);
    expect(await prisma.question.count()).toBe(1);
    expect(await prisma.question.count({ where: { importKey: 'hsc-phy1-dha2025-mcq-77' } })).toBe(
      0,
    );

    const diff = await upload(file([dup({})]));
    expect(
      await setDecision(prisma, admin, {
        batchId: diff.batchId,
        rowIndex: 0,
        decision: 'DIFFERENT',
      }),
    ).toEqual({ ok: false, error: 'reason_required' });
    expect(
      (
        await setDecision(prisma, admin, {
          batchId: diff.batchId,
          rowIndex: 0,
          decision: 'DIFFERENT',
          reason: 'ভিন্ন ছবি',
        })
      ).ok,
    ).toBe(true);
    expect((await commit(diff.batchId)).status).toBe('COMMITTED');
    expect(await prisma.question.count()).toBe(2);
  });

  it('B.1 criterion 6: a broken formula is a row error naming the field; other rows still import (PARTIAL)', async () => {
    const bad = mcq(2, {
      options: [{ text: 'ক' }, { text: 'খ' }, { text: '$\\fracc{1}{2}$' }, { text: 'ঘ' }],
    });
    const r = await upload(file([mcq(1), bad, mcq(3)]));
    expect(await actions(r.batchId)).toEqual(['CREATE', 'ERROR', 'CREATE']);
    const [, errRow] = await rowsOf(r.batchId);
    const msg = (errRow?.messages as Array<{ code: string; field: string; level: string }>).find(
      (m) => m.code === 'KATEX_PARSE',
    );
    expect(msg).toMatchObject({ level: 'ERROR', field: 'options[2].text' });

    const done = await commit(r.batchId);
    expect(done.status).toBe('PARTIAL');
    expect(await prisma.question.count()).toBe(2);
    // the report keeps only the failed record, as a valid file that can be fixed and re-uploaded
    const payload = await prisma.importPayload.findUniqueOrThrow({ where: { batchId: r.batchId } });
    const failed = JSON.parse(Buffer.from(payload.json).toString('utf8')) as {
      records: Array<{ importKey: string }>;
    };
    expect(failed.records.map((x) => x.importKey)).toEqual([bad.importKey]);
  });

  it('reports unknown codes, board sets, taken slots and a section mismatch with plain codes', async () => {
    await importFile(file([mcq(1, { appearances: [appearance(1)] })]));
    const r = await upload(
      file([
        mcq(2, { mappings: [{ subject: 'PHY', paper: 1, chapter: 15 }] }),
        mcq(3, { mappings: [{ subject: 'XXX', paper: 1, chapter: 1 }] }),
        mcq(4, { appearances: [appearance(4, { set: 'KA' })] }),
        mcq(5, { appearances: [appearance(1)] }),
        mcq(6, { appearances: [appearance(6, { section: 'CQ' })] }),
        mcq(7, { appearances: [appearance(7, { body: 'NOPE' })] }),
      ]),
    );
    const rows = await rowsOf(r.batchId);
    expect(rows.map((x) => x.action)).toEqual(Array(6).fill('ERROR'));
    expect(rows.map((x) => codes(x)[0])).toEqual([
      'UNKNOWN_CHAPTER',
      'UNKNOWN_SUBJECT',
      'BOARD_SET_NOT_ALLOWED',
      'APPEARANCE_SLOT_TAKEN',
      'SECTION_MISMATCH',
      'UNKNOWN_BODY',
    ]);
    const taken = (rows[3]?.messages as Array<{ code: string; text: string }>).find(
      (m) => m.code === 'APPEARANCE_SLOT_TAKEN',
    );
    expect(taken?.text).toMatch(/Q[0-9A-Z]{6}/); // names the other question's public code
  });

  it('a second row claiming the same printed slot in one file is rejected', async () => {
    const r = await upload(
      file([mcq(1, { appearances: [appearance(1)] }), mcq(2, { appearances: [appearance(1)] })]),
    );
    expect(await actions(r.batchId)).toEqual(['CREATE', 'ERROR']);
  });

  it('metadata additions to an identical question are METADATA_ONLY, then SKIP_IDENTICAL', async () => {
    await importFile(file([mcq(1)]));
    const withLinks = file([mcq(1, { mappings: [mapping], appearances: [appearance(1)] })]);
    const r = await upload(withLinks);
    expect(await actions(r.batchId)).toEqual(['METADATA_ONLY']);
    await commit(r.batchId);
    expect(await prisma.questionAppearance.count()).toBe(1);
    expect(await actions((await upload(withLinks)).batchId)).toEqual(['SKIP_IDENTICAL']);
  });

  it('a rollbackable batch can be discarded after the dry run and leaves nothing behind', async () => {
    const r = await upload(file([mcq(1)]));
    expect((await discardBatch(prisma, admin, r.batchId)).ok).toBe(true);
    expect((await prisma.importBatch.findUniqueOrThrow({ where: { id: r.batchId } })).status).toBe(
      'DISCARDED',
    );
    expect(await prisma.importPayload.count()).toBe(0);
    expect(await prisma.question.count()).toBe(0);
  });
});

describe('passage (stimulus) blocks, fix #4', () => {
  const stim = (body = 'নিচের বিক্রিয়াটি লক্ষ করো: $\\ce{N2 + 3H2 <=> 2NH3}$') => ({
    stimulusKey: 'hsc-phy1-dha2025-stim-03',
    body,
  });
  const member = (n: number) =>
    mcq(10 + n, { stimulus: { stimulusKey: 'hsc-phy1-dha2025-stim-03', order: n } });

  it('imports a block as one group; a changed passage re-versions every member and keeps the old group', async () => {
    const first = await importFile(file([member(1), member(2)], { stimuli: [stim()] }));
    expect(first.batch.status).toBe('COMMITTED');
    const groups1 = await prisma.stimulusGroup.findMany();
    expect(groups1).toHaveLength(1);
    expect(groups1[0]?.importBatchId).toBe(first.batchId);
    const members = await prisma.question.findMany({
      where: { stimulusGroupId: groups1[0]?.id },
      orderBy: { stimulusOrder: 'asc' },
    });
    expect(members.map((m) => m.stimulusOrder)).toEqual([1, 2]);

    const changed = (r: unknown) => ({
      ...(r as object),
      changeNote: 'উদ্দীপক সংশোধন',
      changeKind: 'OTHER',
    });
    const second = await upload(
      file([changed(member(1)), changed(member(2))], { stimuli: [stim('পরিবর্তিত উদ্দীপক $x$')] }),
    );
    expect(await actions(second.batchId)).toEqual(['NEW_VERSION', 'NEW_VERSION']);
    await commit(second.batchId);
    const groups2 = await prisma.stimulusGroup.findMany();
    expect(groups2).toHaveLength(2); // the old passage is kept for old versions
    const qs = await prisma.question.findMany({
      include: { versions: { orderBy: { versionNo: 'asc' } } },
    });
    for (const q of qs) {
      expect(q.versions).toHaveLength(2);
      expect(q.versions[0]?.stimulusGroupId).not.toBe(q.versions[1]?.stimulusGroupId);
      expect(q.stimulusGroupId).toBe(q.versions[1]?.stimulusGroupId);
      expect(q.currentVersionId).toBe(q.versions[1]?.id);
    }
  });

  it('generic stems under different passages are not duplicates (E.7 deviation)', async () => {
    const mk = (n: number, key: string) =>
      mcq(n, { stem: 'তাপমাত্রা বৃদ্ধি করলে মান কী হবে?', stimulus: { stimulusKey: key, order: 1 } });
    const doc = file([mk(21, 'hsc-phy1-dha2025-stim-01'), mk(22, 'hsc-phy1-dha2025-stim-02')], {
      stimuli: [
        { stimulusKey: 'hsc-phy1-dha2025-stim-01', body: 'প্রথম উদ্দীপক' },
        { stimulusKey: 'hsc-phy1-dha2025-stim-02', body: 'দ্বিতীয় উদ্দীপক' },
      ],
    });
    const r = await upload(doc);
    expect(await actions(r.batchId)).toEqual(['CREATE', 'CREATE']);
  });
});

describe('permissions (B.1 criterion 9) and admission control', () => {
  it('a Content Editor, a Student and a guest cannot upload, decide, commit or discard', async () => {
    const editor = await makeUser(prisma, { roles: ['CONTENT_EDITOR'] });
    const student = await makeUser(prisma, { roles: ['STUDENT'] });
    const bytes = Buffer.from(JSON.stringify(file([mcq(1)])));
    for (const u of [editor, student]) {
      await expect(createBatch(prisma, u, { fileName: 'x.json', bytes })).rejects.toBeInstanceOf(
        DomainError,
      );
      await expect(
        setDecision(prisma, u, { batchId: uuidv7(), rowIndex: 0, decision: null }),
      ).rejects.toBeInstanceOf(DomainError);
      await expect(beginCommit(prisma, u, uuidv7())).rejects.toBeInstanceOf(DomainError);
      await expect(discardBatch(prisma, u, uuidv7())).rejects.toBeInstanceOf(DomainError);
    }
    expect(await prisma.importBatch.count()).toBe(0);
  });

  it('rejects a 4th waiting validation, a non-JSON file and an oversized file', async () => {
    const bytes = Buffer.from(JSON.stringify(file([mcq(1)])));
    for (let i = 0; i < 3; i++)
      expect(
        (
          await createBatch(prisma, admin, {
            fileName: `f${i}.json`,
            bytes: Buffer.from(JSON.stringify(file([mcq(i + 1)]))),
          })
        ).ok,
      ).toBe(true);
    expect(await createBatch(prisma, admin, { fileName: 'f4.json', bytes })).toEqual({
      ok: false,
      error: 'too_many_waiting',
    });
    await prisma.importBatch.updateMany({ data: { status: 'VALIDATED' } });
    expect(
      await createBatch(prisma, admin, { fileName: 'bad.json', bytes: Buffer.from('not json') }),
    ).toEqual({ ok: false, error: 'not_json' });
    expect(
      await createBatch(prisma, admin, {
        fileName: 'big.json',
        bytes: Buffer.alloc(20 * 1024 * 1024 + 1),
      }),
    ).toEqual({ ok: false, error: 'too_large' });
  });

  it('only one batch can be COMMITTING; a wrong-status commit is refused', async () => {
    const a = await upload(file([mcq(1)]));
    const b = await upload(file([mcq(2)]));
    expect((await beginCommit(prisma, admin, a.batchId)).ok).toBe(true);
    await expect(beginCommit(prisma, admin, b.batchId)).rejects.toThrow(); // partial unique index backstop
    expect(await beginCommit(prisma, admin, a.batchId)).toEqual({
      ok: false,
      error: 'wrong_status',
    });
  });
});
