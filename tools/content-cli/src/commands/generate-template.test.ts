import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { run } from '../cli';
import { readStructure, type Structure } from '../lib/structure';
import { CQ_COLUMNS, MCQ_COLUMNS, STIMULUS_COLUMNS } from '../lib/columns';
import type { Batch } from '../lib/batch';
import {
  REF_ACADEMIC,
  REF_ENUMS,
  academicRows,
  buildAppsScript,
  buildGenerateTemplate,
  templateColumns,
} from './generate-template';
import { sheet2jsonCommand } from './sheet2json';

const ROOT_STRUCTURE = fileURLToPath(new URL('../../../../structure.json', import.meta.url));
let dir: string;
let structure: Structure;
let xlsx: string;
let gs: string;

const sheetRows = (ws: ExcelJS.Worksheet): string[][] => {
  const out: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (r) => {
    const cells: string[] = [];
    for (let i = 1; i <= r.cellCount; i++) cells.push(String(r.getCell(i).value ?? ''));
    out.push(cells);
  });
  return out;
};

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gt-'));
  structure = await readStructure(ROOT_STRUCTURE);
  xlsx = join(dir, 'template.xlsx');
  gs = join(dir, 'google-sheets-cascading-dropdowns.gs');
  expect(await run(['generate-template', '-s', ROOT_STRUCTURE, '-o', xlsx])).toBe(0);
}, 60_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('generate-template', () => {
  it('writes the workbook and the .gs next to it', async () => {
    expect((await readFile(gs, 'utf8')).length).toBeGreaterThan(100);
    expect(await run(['generate-template', '-o', xlsx])).not.toBe(0); // --structure is required
  });

  it('has every required tab', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xlsx);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'INSTRUCTIONS',
      'MCQ',
      'CQ',
      'stimuli',
      REF_ACADEMIC,
      REF_ENUMS,
    ]);
  });

  it('lists all 663 topics of 81 chapters once each, from 9 papers', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xlsx);
    const [head, ...rows] = sheetRows(wb.getWorksheet(REF_ACADEMIC)!);
    expect(head).toEqual(['subject', 'paper', 'chapter', 'topic']);
    expect(rows).toHaveLength(663);
    expect(new Set(rows.map((r) => r.join('|'))).size).toBe(663);
    expect(new Set(rows.map((r) => r.slice(0, 3).join('|'))).size).toBe(81);
    expect(new Set(rows.map((r) => r.slice(0, 2).join('|'))).size).toBe(9);
    expect(rows).toEqual(academicRows(structure));
  });

  it('has the boards and enums, with JES as in structure.json', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xlsx);
    const [head, ...rows] = sheetRows(wb.getWorksheet(REF_ENUMS)!);
    for (const name of [
      'board',
      'exam_kind',
      'section',
      'subject',
      'mcq_format',
      'key_source',
      'difficulty',
      'variant_type',
      'key',
      'exam_only',
    ])
      expect(head).toContain(name);
    const board = head!.indexOf('board');
    const boards = rows.map((r) => r[board]).filter(Boolean);
    expect(boards).toEqual(
      expect.arrayContaining(['DHA', 'RAJ', 'CUM', 'JES', 'CTG', 'BAR', 'SYL', 'DIN', 'MYM']),
    );
    expect(boards).toContain('ALL_BOARDS');
  });

  it('puts dropdowns on the enum columns and a note on set', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xlsx);
    const mcq = wb.getWorksheet('MCQ')!;
    const col = (k: string) => templateColumns('mcq').findIndex((c) => c.key === k) + 1;
    for (const k of [
      'board',
      'exam_kind',
      'section',
      'subject',
      'mcq_format',
      'key_source',
      'difficulty',
      'variant_type',
      'key',
      'exam_only',
    ])
      expect(mcq.getCell(3, col(k)).dataValidation?.formulae?.[0]).toMatch(/^_ref_enums!/);
    expect(mcq.getCell(3, col('set')).dataValidation?.type).toBeUndefined();
    expect(JSON.stringify(mcq.getCell(1, col('set')).note)).toContain('EMPTY');
    expect(mcq.getCell(3, col('stem')).value).toBeNull(); // no sample data rows
  });

  it('has no syllabus_variant or short-syllabus text in any sheet or in the script', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xlsx);
    const all = wb.worksheets.map((w) => JSON.stringify(sheetRows(w))).join('\n');
    const script = await readFile(gs, 'utf8');
    for (const text of [all, script]) {
      expect(text).not.toMatch(/syllabus/i);
      expect(text).not.toMatch(/SHORT_2022/);
    }
  });

  it('the script reads _ref_academic and holds no topic or chapter literals', async () => {
    const script = buildAppsScript();
    expect(script).toBe(await readFile(gs, 'utf8'));
    expect(script).toContain(REF_ACADEMIC);
    for (const s of structure.subjects)
      for (const p of s.papers)
        for (const c of p.chapters) for (const t of c.topics) expect(script).not.toContain(t);
  });

  it('MCQ, CQ and stimuli headers match sheet2json column keys and round-trip', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(xlsx);
    const without = (cols: Array<{ key: string }>) =>
      cols.map((c) => c.key).filter((k) => k !== 'syllabus_variant');
    expect(sheetRows(wb.getWorksheet('MCQ')!)[0]).toEqual(without(MCQ_COLUMNS));
    expect(sheetRows(wb.getWorksheet('CQ')!)[0]).toEqual(without(CQ_COLUMNS));
    expect(sheetRows(wb.getWorksheet('stimuli')!)[0]).toEqual(without(STIMULUS_COLUMNS));

    // fill one MCQ and one CQ row and a stimulus, then read them with sheet2json
    const fill = (name: string, data: Record<string, string>) => {
      const ws = wb.getWorksheet(name)!;
      const keys = sheetRows(ws)[0]!;
      ws.addRow(keys.map((k) => data[k] ?? ''));
    };
    const base = {
      board: 'DHA',
      year: '2023',
      exam_kind: 'HSC_BOARD',
      subject: 'PHY',
      paper: '1',
      chapter: '1',
      topic: 'units-dimensions-prefixes',
      import_key: 'k-1',
    };
    fill('MCQ', {
      ...base,
      section: 'MCQ',
      q_no: '1',
      stem: 'stem',
      opt1: 'a',
      opt2: 'b',
      opt3: 'c',
      opt4: 'd',
      key: 'ক',
      key_source: 'BOOK_KEY',
      stimulus_key: 's1',
      stimulus_order: '1',
    });
    fill('CQ', {
      ...base,
      import_key: 'k-2',
      section: 'CQ',
      q_no: '1',
      stem: 'stimulus',
      sub_label: 'ক',
      sub_prompt: 'p',
      sub_marks: '1',
      sub_answer: 'a',
    });
    fill('stimuli', { stimulus_key: 's1', title_bn: 't', body: 'b' });
    const filled = join(dir, 'filled.xlsx');
    await wb.xlsx.writeFile(filled);
    const out = join(dir, 'batch.json');
    await sheet2jsonCommand(filled, { out });
    const batch = JSON.parse(await readFile(out, 'utf8')) as Batch;
    expect(batch.records).toHaveLength(2);
    expect(batch.stimuli).toHaveLength(1);
  });

  it('is deterministic: two builds give identical sheet contents', () => {
    const dump = (st: Structure) =>
      JSON.stringify(buildGenerateTemplate(st).worksheets.map((w) => [w.name, sheetRows(w)]));
    expect(dump(structure)).toBe(dump(structure));
    expect(buildAppsScript()).toBe(buildAppsScript());
  });
});
