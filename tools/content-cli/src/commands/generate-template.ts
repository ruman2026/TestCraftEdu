import { dirname, join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { CliError } from '../lib/batch';
import { readStructure, type Structure } from '../lib/structure';
import {
  COGNITIVE,
  CQ_LABEL_CHARS,
  EXAM_KINDS,
  KEY_SOURCES,
  MCQ_FORMAT_LABELS,
  TABS,
  TAB_COLUMNS,
  VARIANT_TYPES,
  type Column,
} from '../lib/columns';

/**
 * `generate-template`: the team workbook built from the locked root structure.json.
 * Full-Syllabus-Only (CLAUDE.md founder override): no syllabus_variant column, list or script anywhere.
 */

export const REF_ACADEMIC = '_ref_academic';
export const REF_ENUMS = '_ref_enums';
export const INSTRUCTIONS = 'INSTRUCTIONS';
export const DEFAULT_APPS_SCRIPT = 'google-sheets-cascading-dropdowns.gs';
/** _ref_academic header row (row 1). The Apps Script finds the columns by these names. */
export const REF_ACADEMIC_HEADERS = ['subject', 'paper', 'chapter', 'topic'] as const;
const DATA_ROWS = 1000; // data rows (3..1002) that carry dropdowns

const YN = ['yes', 'no'] as const;
const DIFFICULTY = ['EASY', 'MEDIUM', 'HARD'] as const;
const SECTIONS = ['MCQ', 'CQ', 'COMBINED'] as const;
const KEY_VALUES = ['ক', 'খ', 'গ', 'ঘ', '1', '2', '3', '4'] as const;

/** The sheet columns without anything short-syllabus. */
export function templateColumns(tab: keyof typeof TAB_COLUMNS): Column[] {
  return TAB_COLUMNS[tab].filter((c) => c.key !== 'syllabus_variant');
}

/** Static enums for _ref_enums; one column each, header = enum name. Dynamic ones come from the structure. */
export function enumLists(st: Structure): Array<[name: string, values: readonly string[]]> {
  const papers = [...new Set(st.subjects.flatMap((s) => s.papers.map((p) => String(p.paperNo))))];
  return [
    ['board', ['ALL_BOARDS', ...st.bodies.filter((b) => b !== 'ALL_BOARDS')]],
    ['exam_kind', EXAM_KINDS],
    ['section', SECTIONS],
    ['subject', st.subjects.map((s) => s.code)],
    ['paper', papers.sort((a, b) => Number(a) - Number(b))],
    ['mcq_format', MCQ_FORMAT_LABELS],
    ['key_source', KEY_SOURCES],
    ['difficulty', DIFFICULTY],
    ['variant_type', VARIANT_TYPES],
    ['key', KEY_VALUES],
    ['exam_only', YN],
    ['sub_label', CQ_LABEL_CHARS],
    ['sub_cognitive', COGNITIVE],
  ];
}

/** Rows of _ref_academic in file order: [subject, paper, chapter, topic]. */
export function academicRows(st: Structure): Array<[string, string, string, string]> {
  const out: Array<[string, string, string, string]> = [];
  for (const s of st.subjects)
    for (const p of s.papers)
      for (const c of p.chapters)
        for (const t of c.topics) out.push([s.code, String(p.paperNo), String(c.chapterNo), t]);
  return out;
}

function colLetter(n: number): string {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26))
    s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

const HEADER_NOTES: Record<string, string> = {
  set: 'Leave EMPTY for board papers (exam_kind HSC_BOARD / SSC_BOARD). Fill only for papers that have sets (e.g. a model test).',
  board: 'Exam body code (DHA, RAJ, … or ALL_BOARDS for an all-board paper).',
  paper: 'Paper number; 0 = single-paper subject (e.g. ICT).',
  chapter: 'Chapter number (an integer). In Google Sheets the dropdown follows subject and paper.',
  topic: 'Topic slug. In Google Sheets the dropdown follows subject, paper and chapter.',
  key: 'ক/খ/গ/ঘ or 1–4. Needs key_source.',
  exam_only: 'yes = exam-only question (never shown in public lists or practice).',
};

const INSTRUCTION_LINES: string[] = [
  'HSC question sheet: how to fill this workbook',
  '',
  'Tabs: MCQ (one row per MCQ), CQ (one row per sub-question; rows of one question share an import_key), stimuli (passages shared by several MCQs).',
  'Row 1 = column keys (do not edit). Row 2 = Bengali labels (ignored on import). Fill data from row 3.',
  'Dropdown values come from the _ref_enums tab. Subject, paper, chapter and topic come from _ref_academic.',
  'Google Sheets: paste google-sheets-cascading-dropdowns.gs into Extensions > Apps Script and save. Then chapter and topic dropdowns follow the subject and paper you pick.',
  'set must stay empty when exam_kind is HSC_BOARD or SSC_BOARD.',
  'A key needs a key_source. Never guess a key: leave it blank if unknown.',
  'Passage questions: give the same stimulus_key on each MCQ and put the passage once on the stimuli tab; stimulus_order keeps the block in order.',
  'Convert with: content-cli sheet2json <this file> -o batch.json',
  'This template has no sample questions on purpose, so nothing fake can reach an import.',
];

/** Builds the workbook. Deterministic: fixed timestamps, input order preserved. */
export function buildGenerateTemplate(st: Structure): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const epoch = new Date(Date.UTC(2000, 0, 1));
  wb.created = epoch;
  wb.modified = epoch;
  wb.creator = 'content-cli';

  const ins = wb.addWorksheet(INSTRUCTIONS);
  INSTRUCTION_LINES.forEach((l, i) => (ins.getCell(i + 1, 1).value = l));
  ins.getCell(1, 1).font = { bold: true, size: 14 };
  ins.getColumn(1).width = 120;

  const mcq = wb.addWorksheet(TABS.mcq);
  const cq = wb.addWorksheet(TABS.cq);
  const stimuli = wb.addWorksheet(TABS.stimuli);

  const ref = wb.addWorksheet(REF_ACADEMIC);
  ref.addRow([...REF_ACADEMIC_HEADERS]).font = { bold: true };
  for (const r of academicRows(st)) ref.addRow(r);
  ref.views = [{ state: 'frozen', ySplit: 1 }];
  // keep digits as text so "10" does not sort or compare as a number in scripts
  for (const c of [2, 3]) ref.getColumn(c).numFmt = '@';

  const enums = wb.addWorksheet(REF_ENUMS);
  const ranges = new Map<string, string>();
  enumLists(st).forEach(([name, values], i) => {
    enums.getCell(1, i + 1).value = name;
    enums.getCell(1, i + 1).font = { bold: true };
    values.forEach((v, j) => (enums.getCell(j + 2, i + 1).value = v));
    const l = colLetter(i + 1);
    ranges.set(name, `${REF_ENUMS}!$${l}$2:$${l}$${values.length + 1}`);
  });
  enums.views = [{ state: 'frozen', ySplit: 1 }];

  const sheets = { mcq, cq, stimuli } as const;
  for (const tab of ['mcq', 'cq', 'stimuli'] as const) {
    const ws = sheets[tab];
    const cols = templateColumns(tab);
    ws.addRow(cols.map((c) => c.key)).font = { bold: true };
    ws.addRow(cols.map((c) => c.bn)).font = { italic: true };
    ws.views = [{ state: 'frozen', ySplit: 2 }];
    cols.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.width ?? 16;
      const note = HEADER_NOTES[c.key];
      if (note) ws.getCell(1, i + 1).note = note;
      const range = ranges.get(c.key);
      if (!range || !ENUM_COLUMNS.has(c.key)) return;
      for (let r = 3; r < 3 + DATA_ROWS; r++) {
        ws.getCell(r, i + 1).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [range],
          showErrorMessage: true,
          errorTitle: c.key,
          error: `Choose a value from the list (${c.key})`,
        };
      }
    });
  }
  return wb;
}

/** Columns whose dropdown is a static or structure-derived enum (chapter and topic are script-driven). */
const ENUM_COLUMNS = new Set([
  'board',
  'exam_kind',
  'section',
  'subject',
  'paper',
  'mcq_format',
  'key_source',
  'difficulty',
  'variant_type',
  'key',
  'exam_only',
  'sub_label',
  'sub_cognitive',
]);

/** Apps Script text. No topic or chapter literals: it only reads _ref_academic. */
export function buildAppsScript(): string {
  return `/**
 * Cascading dropdowns for the HSC question sheet (generated by content-cli generate-template).
 * Paste into Extensions > Apps Script and save. Reads the ${REF_ACADEMIC} tab, so new subjects,
 * papers, chapters and topics need no change here. Order: subject -> paper -> chapter -> topic.
 */
var SHEETS = ['${TABS.mcq}', '${TABS.cq}'];
var REF_SHEET = '${REF_ACADEMIC}';
var HEADER_ROW = 1;
var FIRST_DATA_ROW = 3;
var LEVELS = ['subject', 'paper', 'chapter', 'topic'];

function onEdit(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  if (SHEETS.indexOf(sheet.getName()) < 0) return;
  var cols = levelColumns_(sheet);
  if (!cols) return;
  var startRow = Math.max(e.range.getRow(), FIRST_DATA_ROW);
  var endRow = e.range.getLastRow();
  if (endRow < startRow) return;
  var level = -1;
  for (var i = 0; i < LEVELS.length; i++) {
    var c = cols[LEVELS[i]];
    if (c >= e.range.getColumn() && c <= e.range.getLastColumn()) { level = i; break; }
  }
  if (level < 0) return;
  var ref = SpreadsheetApp.getActive().getSheetByName(REF_SHEET);
  if (!ref) return;
  var table = ref.getDataRange().getDisplayValues().slice(1); // [subject, paper, chapter, topic]
  for (var r = startRow; r <= endRow; r++) refreshRow_(sheet, cols, table, r, level, true);
}

/** Re-applies the dropdowns on every data row (run once from the Apps Script editor after pasting). */
function refreshAll() {
  var ref = SpreadsheetApp.getActive().getSheetByName(REF_SHEET);
  if (!ref) return;
  var table = ref.getDataRange().getDisplayValues().slice(1);
  SHEETS.forEach(function (name) {
    var sheet = SpreadsheetApp.getActive().getSheetByName(name);
    if (!sheet) return;
    var cols = levelColumns_(sheet);
    if (!cols) return;
    for (var r = FIRST_DATA_ROW; r <= sheet.getLastRow(); r++) refreshRow_(sheet, cols, table, r, 0, false);
  });
}

function levelColumns_(sheet) {
  var header = sheet.getRange(HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0];
  var cols = {};
  for (var i = 0; i < LEVELS.length; i++) {
    var idx = header.indexOf(LEVELS[i]);
    if (idx < 0) return null;
    cols[LEVELS[i]] = idx + 1;
  }
  return cols;
}

// level = the level that changed; deeper levels are cleared when clear is true and their value is no longer valid.
function refreshRow_(sheet, cols, table, row, level, clear) {
  var chosen = [];
  for (var i = 0; i < LEVELS.length; i++) chosen.push(String(sheet.getRange(row, cols[LEVELS[i]]).getDisplayValue()).trim());
  for (var d = Math.max(level, 0); d < LEVELS.length; d++) {
    var options = optionsFor_(table, chosen, d);
    var cell = sheet.getRange(row, cols[LEVELS[d]]);
    if (d === 0 || chosen[d - 1] !== '') {
      cell.setDataValidation(options.length === 0 ? null :
        SpreadsheetApp.newDataValidation().requireValueInList(options, true).setAllowInvalid(false).build());
    } else {
      cell.setDataValidation(null);
    }
    if (clear && d > level && chosen[d] !== '' && options.indexOf(chosen[d]) < 0) {
      cell.clearContent();
      chosen[d] = '';
    }
  }
}

// Distinct values of column d, filtered by the already chosen levels above it.
function optionsFor_(table, chosen, d) {
  var seen = {};
  var out = [];
  for (var i = 0; i < table.length; i++) {
    var row = table[i];
    var ok = true;
    for (var k = 0; k < d; k++) if (row[k] !== chosen[k]) { ok = false; break; }
    if (!ok || row[d] === '' || seen[row[d]]) continue;
    seen[row[d]] = true;
    out.push(row[d]);
  }
  if (d === 2) out.sort(function (a, b) { return Number(a) - Number(b); });
  return out;
}
`;
}

export async function generateTemplateCommand(opts: {
  structure?: string;
  out?: string;
  appsScript?: string;
}): Promise<void> {
  if (!opts.structure)
    throw new CliError('generate-template needs -s/--structure <structure.json>');
  if (!opts.out) throw new CliError('generate-template needs -o/--out <template.xlsx>');
  const st = await readStructure(opts.structure);
  const gs = opts.appsScript ?? join(dirname(opts.out), DEFAULT_APPS_SCRIPT);
  await mkdir(dirname(opts.out), { recursive: true });
  await buildGenerateTemplate(st).xlsx.writeFile(opts.out);
  await mkdir(dirname(gs), { recursive: true });
  await writeFile(gs, buildAppsScript(), 'utf8');
  console.log(`wrote ${opts.out}\nwrote ${gs}`);
}
