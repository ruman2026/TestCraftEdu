import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generatePublicCode } from '@hsc/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publicCodeParam } from '@/dto/admin/questions.schema';
import { loadGolden } from '@/lib/golden/load';
import { academicNeeds } from '@/lib/golden/academic-needs';
import { goldenAcademicWorld, uploadGolden } from '@/lib/golden/test-world';
import { commit, prisma, resetWorld, wipe } from '@/lib/imports/test-support';
import {
  loadFilterOptions,
  loadQuestionList,
  loadQuestionPreview,
  stemExcerpt,
} from './admin-read';

// ADM-07 / ADM-08 read side against the imported Golden Dataset (B.1 criterion 3: "Needs chapter").
const set = loadGolden();
let dir: string;
const codeOf: Record<string, string> = {};

beforeAll(async () => {
  await resetWorld();
  await goldenAcademicWorld(set);
  dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-admin-read-'));
  await commit(await uploadGolden(set, dir));
  for (const q of await prisma.question.findMany({ select: { importKey: true, publicCode: true } }))
    if (q.importKey) codeOf[q.importKey] = q.publicCode;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await wipe();
  await prisma.$disconnect();
});

const keysWhere = (f: (r: (typeof set.doc.records)[number]) => boolean) =>
  set.doc.records.filter(f).map((r) => codeOf[r.importKey] as string);

describe('question list (ADM-07)', () => {
  it('lists every imported question, oldest first, with no HTML in the excerpt', async () => {
    const page = await loadQuestionList(prisma, {}, { limit: 100 });
    expect(page.items).toHaveLength(set.doc.records.length);
    expect(page.nextCursor).toBeNull();
    for (const i of page.items) expect(i.stemExcerpt).not.toMatch(/<[a-z]/i);
  });

  it('"Needs chapter" lists exactly the unmapped questions, and a mapped one leaves it (B.1 criterion 3)', async () => {
    const page = await loadQuestionList(prisma, { needsChapter: true });
    expect(page.items.map((i) => i.publicCode).sort()).toEqual(
      keysWhere((r) => (r.mappings ?? []).length === 0).sort(),
    );
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((i) => i.mappingCount === 0 && i.chapterLabel === null)).toBe(true);
  });

  it('shows a two-mapping question once, with mappingCount 2', async () => {
    const [code] = keysWhere((r) => (r.mappings ?? []).length === 2);
    const page = await loadQuestionList(prisma, {}, { limit: 100 });
    const row = page.items.filter((i) => i.publicCode === code);
    expect(row).toHaveLength(1);
    expect(row[0]?.mappingCount).toBe(2);
  });

  it('pages with a keyset cursor and clamps the page size', async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 50; guard++) {
      const p = await loadQuestionList(prisma, {}, { limit: 5, cursor });
      seen.push(...p.items.map((i) => i.publicCode));
      if (!p.nextCursor) break;
      cursor = p.nextCursor;
    }
    expect(seen).toHaveLength(set.doc.records.length);
    expect(new Set(seen).size).toBe(seen.length);
    expect(
      (await loadQuestionList(prisma, {}, { limit: 100000 })).items.length,
    ).toBeLessThanOrEqual(100);
  });

  it('filters by type, subject, chapter and triage', async () => {
    const cq = await loadQuestionList(prisma, { type: 'CQ' });
    expect(cq.items.length).toBe(set.doc.records.filter((r) => r.type === 'CQ').length);
    const che = await loadQuestionList(prisma, { subject: 'CHEM' });
    expect(che.items.length).toBeGreaterThan(0);
    expect(che.items.every((i) => i.chapterLabel?.includes('CHEM'))).toBe(true); // names from goldenAcademicWorld
    const opts = await loadFilterOptions(prisma);
    expect(opts.subjects.map((s) => s.code).sort()).toEqual(
      [...new Set(['PHY', ...academicNeeds(set.doc).subjects.map((x) => x.code)])].sort(),
    );
    const ch = opts.chapters[0];
    expect(ch).toBeDefined();
    const byChapter = await loadQuestionList(prisma, { chapterId: ch?.id });
    expect(byChapter.items.length).toBeGreaterThan(0);
    expect((await loadQuestionList(prisma, { triage: 'RED' })).items).toEqual([]);
  });

  it('never lists a teacher-private question', async () => {
    const teacher = await prisma.user.findFirstOrThrow({ select: { id: true } });
    const any = await prisma.question.findFirstOrThrow({ select: { id: true } });
    await prisma.question.update({ where: { id: any.id }, data: { ownerTeacherId: teacher.id } });
    try {
      const page = await loadQuestionList(prisma, {}, { limit: 100 });
      expect(page.items).toHaveLength(set.doc.records.length - 1);
    } finally {
      await prisma.question.update({ where: { id: any.id }, data: { ownerTeacherId: null } });
    }
  });
});

describe('question preview (ADM-08)', () => {
  it('returns a strict DTO for every imported question', async () => {
    for (const r of set.doc.records) {
      const dto = await loadQuestionPreview(prisma, codeOf[r.importKey] as string);
      expect(dto, r.importKey).not.toBeNull();
      if (set.kind === 'sample') expect([dto?.isSample, dto?.status]).toEqual([true, 'DRAFT']);
    }
  });

  it('marks exactly the keyed option correct and carries explanations (admin sees answers)', async () => {
    const r = set.doc.records.find((x) => x.type === 'MCQ' && x.answer && !x.stimulus);
    if (!r?.answer) throw new Error('no MCQ');
    const dto = await loadQuestionPreview(prisma, codeOf[r.importKey] as string);
    expect(dto?.options.filter((o) => o.isCorrect).map((o) => o.position)).toEqual([
      r.answer.correctOption,
    ]);
    expect(dto?.explanation?.conceptHtml).toBeTruthy();
  });

  it('CQ carries all four sub-questions with marks and answers', async () => {
    const r = set.doc.records.find(
      (x) => x.type === 'CQ' && x.subQuestions?.length === 4 && x.stem.includes('asset:'),
    );
    if (!r) throw new Error('no CQ');
    const dto = await loadQuestionPreview(prisma, codeOf[r.importKey] as string);
    expect(dto?.subQuestions.map((s) => s.label)).toEqual(['KA', 'KHA', 'GA', 'GHA']);
    expect(dto?.subQuestions.every((s) => s.answerHtml)).toBe(true);
    expect(dto?.stemHtml).toContain('<img');
    if (r.stem.includes('$')) expect(dto?.stemHtml).toContain('katex'); // math only when the stem has some
  });

  it('passage members know their block, in order', async () => {
    const members = set.doc.records.filter((r) => r.stimulus);
    const dto = await loadQuestionPreview(
      prisma,
      codeOf[members[1]?.importKey as string] as string,
    );
    expect(dto?.stimulus?.order).toBe(members[1]?.stimulus?.order);
    expect(dto?.stimulus?.members.map((m) => m.order)).toEqual(
      [...(dto?.stimulus?.members.map((m) => m.order) ?? [])].sort((a, b) => a - b),
    );
    expect(dto?.stimulus?.bodyHtml).toContain('<img');
  });

  it('lists all three appearances, the family siblings and the all-boards flag', async () => {
    const three = set.doc.records.find((r) => (r.appearances ?? []).length === 3);
    const t = await loadQuestionPreview(prisma, codeOf[three?.importKey as string] as string);
    expect(t?.appearances).toHaveLength(3);
    const fam = set.doc.records.find((r) => r.family);
    const f = await loadQuestionPreview(prisma, codeOf[fam?.importKey as string] as string);
    expect(f?.family?.members.length).toBeGreaterThanOrEqual(2);
    expect(f?.family?.members.filter((m) => m.isThis)).toHaveLength(1);
    const all = set.doc.records.find((r) =>
      (r.appearances ?? []).some((a) => a.body === 'ALL_BOARDS'),
    );
    const a = await loadQuestionPreview(prisma, codeOf[all?.importKey as string] as string);
    expect(a?.appearances.some((x) => x.isAllBoards)).toBe(true);
  });

  it('returns null for an unknown code', async () => {
    expect(await loadQuestionPreview(prisma, 'QZZZZZZ')).toBeNull();
  });
});

describe('route segment and excerpt helpers', () => {
  it('reserves "new": it is never a valid public code, and generated codes always are', () => {
    for (const bad of ['new', 'NEW', 'New', 'Q', 'Q12345', 'Q1234567', 'q7k2m9p', 'QILOU12'])
      expect(publicCodeParam.safeParse(bad).success, bad).toBe(false);
    for (let i = 0; i < 200; i++)
      expect(publicCodeParam.safeParse(generatePublicCode()).success).toBe(true);
  });

  it('stemExcerpt drops formulas, images and markers, and truncates', () => {
    expect(stemExcerpt('এক $\\frac{1}{2}$ দুই ![x](asset:y) **তিন**')).toBe('এক … দুই … তিন');
    expect(stemExcerpt('ক'.repeat(500))).toHaveLength(200);
  });
});
