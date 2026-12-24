import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { beginRollback, runRollback } from '@/lib/imports/rollback';
import {
  admin,
  commit,
  prisma,
  resetWorld,
  rowsOf,
  snapshot,
  wipe,
} from '@/lib/imports/test-support';
import { loadQuestionPreview } from '@/lib/questions/admin-read';
import { refreshQuestionSearch } from '@/lib/questions/search';
import { hasRealGolden, loadGolden, type GoldenDoc } from './load';
import { goldenAcademicWorld, uploadGolden } from './test-world';

// B.1 criteria 1, 6 and 7 against the Golden Dataset: the structural sample and the real 50, each through the same
// ZIP path the wizard uses.
const kinds: Array<'sample' | 'real'> = hasRealGolden() ? ['sample', 'real'] : ['sample'];
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

describe.each(kinds)('Golden Dataset: %s set', (kind) => {
  const set = loadGolden(kind);
  let dir: string;
  const upload = (doc?: unknown, name?: string) => uploadGolden(set, dir, doc ?? set.doc, name);

  beforeEach(async () => {
    await resetWorld();
    await goldenAcademicWorld(set);
    dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-golden-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const clone = (): GoldenDoc => structuredClone(set.doc);

  describe('Golden Dataset import (B.1 criterion 1)', () => {
    it('imports every record with no error row', async () => {
      const batchId = await upload();
      const rows = await rowsOf(batchId);
      const errors = rows.filter((r) => r.action === 'ERROR');
      expect(errors.map((r) => [r.importKey, JSON.stringify(r.messages)])).toEqual([]);
      expect(rows).toHaveLength(set.doc.records.length);
      const batch = await commit(batchId);
      expect(batch.status).toBe('COMMITTED');
      expect(await prisma.question.count()).toBe(set.doc.records.length);
    });

    it('the sample set can only ever produce unpublished sample questions', async () => {
      if (set.kind !== 'sample') return;
      await commit(await upload());
      const qs = await prisma.question.findMany({
        select: { isSample: true, status: true, publishedAt: true },
      });
      expect(
        qs.every((q) => q.isSample && q.status !== 'PUBLISHED' && q.publishedAt === null),
      ).toBe(true);
    });

    it('importing twice leaves identical rows, duplicateHash and versionHash', async () => {
      await commit(await upload());
      const before = await snapshot();
      const second = await upload(undefined, 'golden-again.zip');
      await commit(second);
      expect((await rowsOf(second)).map((r) => r.action)).toEqual(
        set.doc.records.map(() => 'SKIP_IDENTICAL'),
      );
      expect(await snapshot()).toEqual(before);
    });

    it('changing one answer key and re-importing in UPSERT mode creates exactly one new version', async () => {
      await commit(await upload());
      const before = await snapshot();
      const doc = clone();
      const target = doc.records.find((r) => r.type === 'MCQ' && !r.stimulus && r.answer);
      if (!target?.answer) throw new Error('no MCQ to edit');
      target.answer.correctOption = target.answer.correctOption === 1 ? 2 : 1;
      target['changeKind'] = 'ANSWER_KEY_CORRECTION';
      target['changeNote'] = 'golden: key changed for the idempotency test';
      const batchId = await upload(doc, 'golden-changed.zip');
      const rows = await rowsOf(batchId);
      expect(rows.filter((r) => r.action === 'NEW_VERSION').map((r) => r.importKey)).toEqual([
        target.importKey,
      ]);
      expect(rows.filter((r) => r.action === 'SKIP_IDENTICAL')).toHaveLength(
        set.doc.records.length - 1,
      );
      await commit(batchId);
      const after = await snapshot();
      expect(after.versions).toHaveLength(before.versions.length + 1);
      expect(after.questions).toBe(before.questions);
    });
  });

  describe('N.3 shapes survive the import', () => {
    it('stores the passage group whole, in order, with one shared StimulusGroup', async () => {
      await commit(await upload());
      const members = await prisma.question.findMany({
        where: { stimulusGroupId: { not: null } },
        orderBy: { stimulusOrder: 'asc' },
        select: { stimulusGroupId: true, stimulusOrder: true },
      });
      expect(members.length).toBeGreaterThanOrEqual(3);
      expect(new Set(members.map((m) => m.stimulusGroupId)).size).toBe(
        set.doc.stimuli?.length ?? 1,
      );
      expect(members.map((m) => m.stimulusOrder)).toEqual(
        [...members.map((m) => m.stimulusOrder)].sort((a, b) => (a ?? 0) - (b ?? 0)),
      );
    });

    it('keeps the unmapped question unmapped, the two-mapping question at two, and the 3-appearance question at three', async () => {
      await commit(await upload());
      const byMappings = await prisma.question.findMany({
        select: { importKey: true, _count: { select: { mappings: true, appearances: true } } },
      });
      expect(byMappings.some((q) => q._count.mappings === 0 && q._count.appearances > 0)).toBe(
        true,
      );
      expect(byMappings.some((q) => q._count.mappings === 2)).toBe(true);
      expect(byMappings.some((q) => q._count.appearances === 3)).toBe(true);
    });

    it('records the ALL_BOARDS appearance and examOnly, with no syllabus variant', async () => {
      await commit(await upload());
      const sources = await prisma.examSource.findMany({
        select: { examBody: { select: { code: true } }, syllabusVariantId: true, setCode: true },
      });
      expect(sources.some((s) => s.examBody.code === 'ALL_BOARDS')).toBe(true);
      expect(sources.every((s) => s.syllabusVariantId === null)).toBe(true); // Full-Syllabus-Only
      expect(sources.every((s) => s.setCode === null)).toBe(true);
      expect(await prisma.question.count({ where: { examOnly: true } })).toBeGreaterThanOrEqual(1);
    });
  });

  describe('rejections (B.1 criteria 6 and 7)', () => {
    it('a deliberately broken formula is a row error naming the field', async () => {
      const batchId = await upload(set.negative['broken-formula.json'], 'broken.json');
      const [row] = await rowsOf(batchId);
      expect(row?.action).toBe('ERROR');
      const msgs = row?.messages as Array<{ code: string; field: string }>;
      expect(msgs.find((m) => m.code === 'KATEX_PARSE')?.field).toBe('stem');
    });

    it('a Bijoy-encoded stem is rejected with BIJOY_DETECTED', async () => {
      const batchId = await upload(set.negative['bijoy-rejected.json'], 'bijoy.json');
      const [row] = await rowsOf(batchId);
      expect(row?.action).toBe('ERROR');
      expect(JSON.stringify(row?.messages)).toContain('BIJOY_DETECTED');
    });
  });

  describe('printed version after an edit (PRD C.3, ADM-08 ?v=N)', () => {
    it('keeps the appearance on the printed version and lets the preview open it', async () => {
      await commit(await upload());
      const doc = clone();
      const target = doc.records.find(
        (r) => r.type === 'MCQ' && !r.stimulus && (r.appearances?.length ?? 0) > 0,
      );
      if (!target) throw new Error('no MCQ with an appearance');
      const { publicCode } = await prisma.question.findFirstOrThrow({
        where: { importKey: target.importKey },
        select: { publicCode: true },
      });
      const before = await loadQuestionPreview(prisma, publicCode);
      expect(before?.printedVersionNos).toEqual([]); // nothing to "view as printed" yet

      target.stem = `${target.stem} (সংশোধিত)`;
      target['changeKind'] = 'TYPO';
      target['changeNote'] = 'golden: stem edited after the exam';
      await commit(await upload(doc, 'golden-stem.zip'));

      const now = await loadQuestionPreview(prisma, publicCode);
      expect(now).toMatchObject({ versionNo: 2, currentVersionNo: 2, printedVersionNos: [1] });
      expect(now?.appearances.every((a) => a.printedVersionNo === 1)).toBe(true);

      const printed = await loadQuestionPreview(prisma, publicCode, { versionNo: 1 });
      expect(printed).toMatchObject({ versionNo: 1, currentVersionNo: 2 });
      expect(printed?.stemHtml).toBe(before?.stemHtml);
      expect(printed?.versions.find((v) => v.isCurrent)?.versionNo).toBe(2);

      expect(await loadQuestionPreview(prisma, publicCode, { versionNo: 3 })).toBeNull();
    });
  });

  describe('public search flag for golden records (PRD D.3.1)', () => {
    it('drafts are never public, and examOnly stays out even once published', async () => {
      await commit(await upload());
      expect(await prisma.questionSearch.count({ where: { isPublic: true } })).toBe(0);

      // Test database only: stand in for publishing, so examOnly is the one thing left that can exclude a row.
      await prisma.question.updateMany({
        data: { status: 'PUBLISHED', publishedAt: new Date(), isSample: false },
      });
      const ids = await prisma.question.findMany({ select: { id: true, examOnly: true } });
      for (const q of ids) await prisma.$transaction((tx) => refreshQuestionSearch(q.id, tx));

      const examOnly = ids.filter((q) => q.examOnly).map((q) => q.id);
      expect(examOnly.length).toBeGreaterThan(0);
      const hidden = await prisma.questionSearch.findMany({
        where: { isPublic: false },
        select: { questionId: true },
      });
      expect(hidden.map((h) => h.questionId).sort()).toEqual([...examOnly].sort());
    });
  });

  describe('rollback (PRD E.8)', () => {
    it('rolls the whole import back: every created question is deleted and nothing is left behind', async () => {
      const batchId = await upload();
      await commit(batchId);
      expect(await prisma.question.count()).toBe(set.doc.records.length);
      const p = await beginRollback(prisma, admin, batchId);
      if (!p.ok) throw new Error(`rollback refused: ${p.error}`);
      await runRollback(prisma, batchId, admin.id);
      const batch = await prisma.importBatch.findUniqueOrThrow({ where: { id: batchId } });
      expect(batch.status).toBe('ROLLED_BACK');
      for (const t of [
        'question',
        'questionVersion',
        'questionAppearance',
        'questionAcademicMapping',
        'stimulusGroup',
      ] as const)
        expect(await (prisma[t] as unknown as { count: () => Promise<number> }).count(), t).toBe(0);
    });
  });
});
