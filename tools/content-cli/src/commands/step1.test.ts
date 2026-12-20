/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at loosely typed JSON records */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateImportDocument } from '@hsc/content-format';
import { withoutScratch, type Batch } from '../lib/batch';
import { MCQ_COLUMNS } from '../lib/columns';
import type { Structure } from '../lib/structure';
import { normalizeBatch } from './normalize';
import { rowsToBatch, sheet2jsonCommand } from './sheet2json';
import { buildTemplate } from './template';
import { validateBatch } from './validate';

let dir: string;
beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'cc1-'))));
afterAll(async () => rm(dir, { recursive: true, force: true }));

const structure: Structure = {
  subjects: [
    { code: 'PHY', papers: [{ paperNo: 1, chapters: [{ chapterNo: 2, topics: ['vector'] }] }] },
  ],
  bodies: ['DHAKA'],
  syllabusVariants: ['SHORT_2022'],
};

const mcqRow = (over: Record<string, string> = {}) => ({
  import_key: 'dhaka-2023-phy1-mcq-07',
  board: 'DHAKA',
  year: '২০২৩',
  exam_kind: 'HSC_BOARD',
  section: 'MCQ',
  q_no: '৭',
  subject: 'PHY',
  paper: '1',
  chapter: '2',
  topic: 'vector',
  stem: 'বলের একক কী?',
  opt1: 'ক) নিউটন',
  opt2: 'খ) জুল',
  opt3: 'গ) ওয়াট',
  opt4: 'ঘ) পাস্কাল',
  key: 'ক',
  key_source: 'BOOK_KEY',
  ...over,
});
const rows = (...d: Array<Record<string, string>>) => d.map((data, i) => ({ row: i + 3, data }));

describe('template', () => {
  it(
    'has MCQ, CQ and stimuli tabs, English + Bengali headers and dropdowns fed by the structure file',
    { timeout: 60_000 },
    async () => {
      const path = join(dir, 't.xlsx');
      await (await buildTemplate(structure)).xlsx.writeFile(path);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(path);
      expect(wb.worksheets.map((w) => w.name)).toEqual(
        expect.arrayContaining(['MCQ', 'CQ', 'stimuli']),
      );
      const mcq = wb.getWorksheet('MCQ')!;
      expect(mcq.getRow(1).getCell(1).value).toBe('import_key');
      expect(mcq.getRow(2).getCell(1).value).toBe('ইমপোর্ট কী');
      const col = (k: string) => MCQ_COLUMNS.findIndex((c) => c.key === k) + 1;
      expect(mcq.getCell(3, col('key_source')).dataValidation?.type).toBe('list');
      expect(mcq.getCell(3, col('subject')).dataValidation?.formulae?.[0]).toMatch(/^lists!/);
      const lists = wb.getWorksheet('lists')!;
      const values: unknown[] = [];
      lists.eachRow((r) => r.eachCell((c) => values.push(c.value)));
      expect(values).toEqual(
        expect.arrayContaining(['PHY', 'DHAKA', 'ALL_BOARDS', 'SHORT_2022', 'NONE']),
      );
    },
  );
});

describe('sheet2json', () => {
  it('maps an MCQ row: Bengali key and digits, appearance, mapping, no set for a board paper', () => {
    const b = rowsToBatch({ mcq: rows(mcqRow({ set: 'ক' })) });
    const r = b.records[0] as Record<string, any>;
    expect(r.answer).toEqual({ correctOption: 1, keySource: 'BOOK_KEY' });
    expect(r.appearances[0]).toMatchObject({
      body: 'DHAKA',
      year: 2023,
      set: null,
      questionNumber: '7',
      sortKey: 7,
    });
    expect(r.mappings[0]).toMatchObject({ subject: 'PHY', paper: 1, chapter: 2, topic: 'vector' });
    expect(r.options).toHaveLength(4);
  });

  it('a row without a key becomes keySource NONE with the NO_REFERENCE_KEY code', () => {
    const r = rowsToBatch({ mcq: rows(mcqRow({ key: '', key_source: '' })) }).records[0] as Record<
      string,
      any
    >;
    expect(r.answer.keySource).toBe('NONE');
    expect(r.triage.codes).toEqual(['NO_REFERENCE_KEY']);
  });

  it('generates an import key from board/year/q_no when the column is empty', () => {
    const r = rowsToBatch({ mcq: rows(mcqRow({ import_key: '' })) }).records[0] as Record<
      string,
      any
    >;
    expect(r.importKey).toBe('dhaka-2023-phy-1-mcq-7');
  });

  it('groups CQ rows by import_key, maps ক/খ labels, and writes stimuli', () => {
    const cq = (label: string, marks: string, extra = {}) => ({
      import_key: 'dhaka-2023-phy1-cq-01',
      stem: 'উদ্দীপক',
      sub_label: label,
      sub_prompt: `প্রশ্ন ${label}`,
      sub_marks: marks,
      ...extra,
    });
    const b = rowsToBatch({
      cq: rows(cq('ক', '1', { sub_answer: 'উত্তর' }), cq('খ', '2')),
      stimuli: rows({ stimulus_key: 'stim-0001', body: 'অনুচ্ছেদ' }),
    });
    const r = b.records[0] as Record<string, any>;
    expect(b.records).toHaveLength(1);
    expect(r.subQuestions.map((s: any) => s.label)).toEqual(['KA', 'KHA']);
    expect(r.subQuestions[0].answer.text).toBe('উত্তর');
    expect(b.stimuli).toHaveLength(1);
  });

  it('refuses a key without a source and a bad key', () => {
    expect(() => rowsToBatch({ mcq: rows(mcqRow({ key_source: '' })) })).toThrow('key_source');
    expect(() => rowsToBatch({ mcq: rows(mcqRow({ key: 'zz' })) })).toThrow('not ক/খ/গ/ঘ');
  });

  it('reads an .xlsx made from the template (skips the Bengali label row)', async () => {
    const wb = await buildTemplate(structure);
    const ws = wb.getWorksheet('MCQ')!;
    const d = mcqRow();
    ws.addRow(MCQ_COLUMNS.map((c) => (d as Record<string, string>)[c.key] ?? ''));
    const xlsx = join(dir, 'in.xlsx');
    await wb.xlsx.writeFile(xlsx);
    const out = join(dir, 'batch.json');
    await sheet2jsonCommand(xlsx, { out });
    const batch = JSON.parse(
      await (await import('node:fs/promises')).readFile(out, 'utf8'),
    ) as Batch;
    expect(batch.records).toHaveLength(1);
  });
});

describe('normalize', () => {
  it('strips option labels (Yellow code), keeps the batch valid, writes searchText', () => {
    const b = rowsToBatch({ mcq: rows(mcqRow()) });
    normalizeBatch(b);
    const r = b.records[0] as Record<string, any>;
    expect(r.options[0].text).toBe('নিউটন');
    expect(r.triage.codes).toContain('LABEL_NORMALIZED');
    expect(r.triage.status).not.toBe('RED');
    expect(r._cli.normalize.searchText).toContain('নিউটন');
  });

  it('acceptance #7: Bijoy text is flagged BIJOY_DETECTED and the record goes Red; ×, math and English never do', () => {
    const b = rowsToBatch({
      mcq: rows(
        mcqRow({ import_key: 'bijoy-test-0001', stem: 'AvgvK‡K ‡`Lvi Rb¨ Kv‡Q Avmyb' }),
        mcqRow({ import_key: 'clean-test-0001', stem: 'মান কত? 2 × 3 $x^2$ and English' }),
      ),
    });
    const r = normalizeBatch(b);
    expect(r.bijoy).toBe(1);
    expect((b.records[0] as any).triage).toMatchObject({
      status: 'RED',
      codes: expect.arrayContaining(['BIJOY_DETECTED']),
    });
    expect((b.records[1] as any).triage?.status).not.toBe('RED');
  });

  it('re-running clears a code that no longer applies', () => {
    const b = rowsToBatch({ mcq: rows(mcqRow({ stem: 'AvgvK‡K ‡`Lvi Rb¨ Kv‡Q Avmyb' })) });
    normalizeBatch(b);
    (b.records[0] as any).stem = 'ঠিক করা বাংলা প্রশ্ন';
    normalizeBatch(b);
    expect((b.records[0] as any).triage.status).toBe('NOT_RUN');
    expect((b.records[0] as any).triage.codes ?? []).not.toContain('BIJOY_DETECTED');
  });
});

describe('validate', () => {
  const run = (b: Batch, st: Structure | null = structure) =>
    validateBatch(b, { structure: st, assetDir: dir });
  const clean = () => {
    const b = rowsToBatch({ mcq: rows(mcqRow()) });
    normalizeBatch(b);
    return b;
  };

  it('a clean record passes with no errors and the result is accepted by the server validator', () => {
    const b = clean();
    const rep = run(b);
    expect(rep.errors).toBe(0);
    expect(
      validateImportDocument(withoutScratch(b)).records[0]?.messages.filter(
        (m) => m.level === 'ERROR',
      ),
    ).toEqual([]);
  });

  it('acceptance #6: a broken formula names the field and goes Red (KATEX_PARSE; \\ce -> MHCHEM_PARSE)', () => {
    const b = rowsToBatch({
      mcq: rows(
        mcqRow({ import_key: 'katex-test-0001', stem: 'মান $\\frac{1$' }),
        mcqRow({ import_key: 'chem-test-0001', stem: '$\\ce{H2O ->}$ বিক্রিয়া $\\ce{^^}$' }),
      ),
    });
    normalizeBatch(b);
    const rep = run(b);
    const k = rep.records[0]!.messages.find((m) => m.code === 'KATEX_PARSE');
    expect(k?.field).toBe('stem');
    expect((b.records[0] as any).triage).toMatchObject({
      status: 'RED',
      codes: expect.arrayContaining(['KATEX_PARSE']),
    });
    expect(rep.errors).toBeGreaterThan(0);
  });

  it('flags a missing asset file and unknown codes against the structure file', () => {
    const b = rowsToBatch({
      mcq: rows(
        mcqRow({
          stem: 'দেখো ![ছবি](asset:file:nope.png)',
          chapter: '9',
          board: 'XYZ',
          syllabus_variant: 'NOPE',
        }),
      ),
    });
    normalizeBatch(b);
    const codes = run(b).records[0]!.messages.map((m) => m.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'ASSET_MISSING',
        'UNKNOWN_CHAPTER',
        'UNKNOWN_BODY',
        'UNKNOWN_SYLLABUS_VARIANT',
      ]),
    );
    expect((b.records[0] as any).triage.status).toBe('RED');
  });

  it('a found asset file is accepted', async () => {
    await writeFile(join(dir, 'ok.png'), 'x');
    const b = rowsToBatch({ mcq: rows(mcqRow({ stem: 'দেখো ![ছবি](asset:file:ok.png)' })) });
    expect(run(b).records[0]!.messages.some((m) => m.code === 'ASSET_MISSING')).toBe(false);
  });

  it('CQ sub-question without an answer is CQ_SUBQ_MISSING_ANSWER (Red)', () => {
    const b = rowsToBatch({
      cq: rows({
        import_key: 'cq-test-0001',
        stem: 'উদ্দীপক',
        sub_label: 'ক',
        sub_prompt: 'প্রশ্ন',
        sub_marks: '1',
      }),
    });
    run(b, null);
    expect((b.records[0] as any).triage).toMatchObject({
      status: 'RED',
      codes: ['CQ_SUBQ_MISSING_ANSWER'],
    });
  });

  it('keyless records are a warning here (export blocks them), not an error', () => {
    const b = rowsToBatch({ mcq: rows(mcqRow({ key: '', key_source: '' })) });
    normalizeBatch(b);
    const rep = run(b);
    expect(rep.records[0]!.messages.find((m) => m.code === 'UNCONFIRMED_AI_KEY')?.level).toBe(
      'WARNING',
    );
    expect(rep.errors).toBe(0);
  });

  it('a re-run drops codes that were fixed', () => {
    const b = rowsToBatch({ mcq: rows(mcqRow({ stem: '$\\frac{1$' })) });
    run(b);
    expect((b.records[0] as any).triage.status).toBe('RED');
    (b.records[0] as any).stem = '$\\frac{1}{2}$';
    run(b);
    expect((b.records[0] as any).triage.status).toBe('NOT_RUN');
  });
});
