import { readFile } from 'node:fs/promises';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { digitsToAscii } from '@hsc/content-format';
import { CliError, writeBatch, type Batch } from '../lib/batch';
import { CQ_COLUMNS, MCQ_COLUMNS, STIMULUS_COLUMNS, TABS, type Column } from '../lib/columns';

type Row = Record<string, string>;
const BN_LABELS: Record<string, 'KA' | 'KHA' | 'GA' | 'GHA'> = {
  ক: 'KA',
  খ: 'KHA',
  গ: 'GA',
  ঘ: 'GHA',
};
const BOARD_KINDS = new Set(['HSC_BOARD', 'SSC_BOARD']);

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('result' in v) return v.result == null ? '' : String(v.result);
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
}

function rowsFromSheet(ws: ExcelJS.Worksheet, cols: Column[]): Array<{ row: number; data: Row }> {
  const keys: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: false }, (c, n) => (keys[n] = cellText(c.value).trim()));
  const bnLabels = new Set(cols.map((c) => c.bn));
  const out: Array<{ row: number; data: Row }> = [];
  ws.eachRow({ includeEmpty: false }, (r, n) => {
    if (n === 1) return;
    const data: Row = {};
    keys.forEach((k, i) => {
      if (k) data[k] = cellText(r.getCell(i).value).trim();
    });
    const filled = Object.values(data).filter(Boolean);
    if (filled.length === 0) return;
    if (n === 2 && filled.every((v) => bnLabels.has(v))) return; // the Bengali label row
    out.push({ row: n, data });
  });
  return out;
}

function rowsFromCsv(text: string, cols: Column[]): Array<{ row: number; data: Row }> {
  const recs = parseCsv(text, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true,
  }) as Row[];
  const bnLabels = new Set(cols.map((c) => c.bn));
  return recs
    .map((data, i) => ({ row: i + 2, data }))
    .filter(
      ({ data }) =>
        !Object.values(data)
          .filter(Boolean)
          .every((v) => bnLabels.has(v)),
    );
}

const num = (s: string | undefined): number | null => {
  if (!s) return null;
  const n = Number(digitsToAscii(s));
  return Number.isFinite(n) ? n : null;
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function parseKey(raw: string | undefined, where: string): number | null {
  if (!raw) return null;
  const t = digitsToAscii(raw.trim());
  const bn = ['ক', 'খ', 'গ', 'ঘ'].indexOf(t);
  if (bn >= 0) return bn + 1;
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
  throw new CliError(`${where}: key "${raw}" is not ক/খ/গ/ঘ or 1–6`);
}

function common(
  d: Row,
  where: string,
  sectionDefault: 'MCQ' | 'CQ',
  order: number,
  language: 'BN' | 'EN',
) {
  const kind = d['exam_kind'] || '';
  const qno = d['q_no'] ? digitsToAscii(d['q_no']) : '';
  let importKey = d['import_key'] ?? '';
  if (!importKey) {
    if (!d['board'] || !d['year'] || !qno)
      throw new CliError(`${where}: import_key is empty and board/year/q_no are not all filled`);
    importKey = slug(
      [
        d['board'],
        digitsToAscii(d['year']),
        d['subject'] ?? '',
        digitsToAscii(d['paper'] ?? ''),
        sectionDefault,
        qno,
      ]
        .filter(Boolean)
        .join('-'),
    );
  }
  const rec: Record<string, unknown> = { importKey, language };
  if (d['board'] && d['year']) {
    const set = BOARD_KINDS.has(kind) ? null : d['set'] || null;
    rec['appearances'] = [
      {
        body: d['board'].toUpperCase(),
        examKind: kind || 'HSC_BOARD',
        year: num(d['year']),
        subject: (d['subject'] ?? '').toUpperCase(),
        paper: num(d['paper']),
        section: d['section'] || sectionDefault,
        set,
        syllabusVariant: d['syllabus_variant'] || null,
        questionNumber: qno || String(order),
        sortKey: num(qno) ?? order,
      },
    ];
  }
  if (d['subject'] && d['chapter']) {
    rec['mappings'] = [
      {
        subject: d['subject'].toUpperCase(),
        paper: num(d['paper']) ?? 0,
        chapter: num(d['chapter']),
        ...(d['topic'] ? { topic: d['topic'] } : {}),
        primary: true,
      },
    ];
  }
  if (d['difficulty']) rec['difficulty'] = d['difficulty'].toUpperCase();
  if (d['image_files']) {
    const files = d['image_files']
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    const alts = (d['image_alt_bn'] ?? '').split(';').map((s) => s.trim());
    rec['assets'] = files.map((f, i) => ({
      ref: `file:${f}`,
      file: f,
      ...(alts[i] ? { altBn: alts[i] } : {}),
    }));
  }
  if (d['checked_by'])
    rec['triage'] = {
      status: 'NOT_RUN',
      humanCheckedBy: d['checked_by'],
      humanCheckedAt: new Date().toISOString(),
    };
  return rec;
}

export function buildMcq(d: Row, where: string, order: number, language: 'BN' | 'EN') {
  const rec = common(d, where, 'MCQ', order, language);
  const options = [1, 2, 3, 4, 5, 6]
    .map((i) => d[`opt${i}`])
    .filter((t): t is string => !!t)
    .map((text) => ({ text }));
  const key = parseKey(d['key'], where);
  const keySource = d['key_source'] || (key ? '' : 'NONE');
  if (key && !keySource) throw new CliError(`${where}: key is given but key_source is empty`);
  if (keySource === 'NONE' && key)
    throw new CliError(`${where}: key_source NONE cannot carry a key`);
  Object.assign(rec, {
    type: 'MCQ',
    stem: d['stem'] ?? '',
    options,
    mcqFormat:
      d['mcq_format'] === 'বহুপদী' || d['mcq_format'] === 'MULTIPLE_COMPLETION'
        ? 'MULTIPLE_COMPLETION'
        : 'STANDARD',
    // A record with no book key carries a PLACEHOLDER correctOption 1 (the schema requires one). It is never
    // trusted: keySource NONE + code NO_REFERENCE_KEY, and `compare`/`export` ignore it until a human confirms.
    answer: { correctOption: key ?? 1, keySource },
  });
  if (!key) {
    const t = (rec['triage'] as Record<string, unknown> | undefined) ?? { status: 'NOT_RUN' };
    rec['triage'] = { ...t, codes: ['NO_REFERENCE_KEY'] };
  }
  if (d['exam_only']?.toLowerCase() === 'yes') rec['examOnly'] = true;
  if (d['stimulus_key'])
    rec['stimulus'] = { stimulusKey: d['stimulus_key'], order: num(d['stimulus_order']) ?? 1 };
  const notes = [1, 2, 3, 4, 5, 6].map((i) => d[`note${i}`] ?? '').slice(0, options.length);
  if (
    d['explanation_concept'] ||
    d['explanation_reasoning'] ||
    d['misconception'] ||
    notes.some(Boolean)
  ) {
    rec['explanation'] = {
      tier: notes.some(Boolean) ? 2 : 1,
      ...(d['explanation_concept'] ? { concept: d['explanation_concept'] } : {}),
      ...(d['explanation_reasoning'] ? { reasoning: d['explanation_reasoning'] } : {}),
      ...(d['misconception'] ? { misconception: d['misconception'] } : {}),
      ...(notes.some(Boolean) ? { optionNotes: notes.map((n) => n || null) } : {}),
      ...(d['source_ref'] ? { sourceRef: d['source_ref'] } : {}),
      origin: 'HUMAN',
    };
  }
  if (d['family_key'])
    rec['family'] = {
      familyKey: d['family_key'],
      variantType: d['variant_type'] || 'CONCEPT_SAME',
    };
  return rec;
}

function buildCq(rows: Array<{ row: number; data: Row }>, language: 'BN' | 'EN', order: number) {
  const first = rows[0]!;
  const rec = common(first.data, `CQ row ${first.row}`, 'CQ', order, language);
  const subQuestions = rows.map(({ row, data }) => {
    const label = BN_LABELS[data['sub_label'] ?? ''] ?? (data['sub_label'] ?? '').toUpperCase();
    if (!['KA', 'KHA', 'GA', 'GHA'].includes(label))
      throw new CliError(`CQ row ${row}: sub_label must be ক/খ/গ/ঘ`);
    const marks = num(data['sub_marks']);
    if (marks == null) throw new CliError(`CQ row ${row}: sub_marks is empty or not a number`);
    return {
      label,
      prompt: data['sub_prompt'] ?? '',
      marks,
      ...(data['sub_cognitive'] ? { cognitiveLevel: data['sub_cognitive'].toUpperCase() } : {}),
      ...(data['sub_answer']
        ? {
            answer: {
              text: data['sub_answer'],
              origin: 'HUMAN',
              ...(data['sub_answer_source_ref']
                ? { sourceRef: data['sub_answer_source_ref'] }
                : {}),
            },
          }
        : {}),
    };
  });
  return { ...rec, type: 'CQ', stem: first.data['stem'] ?? '', subQuestions };
}

export interface Sheet2JsonOptions {
  out?: string;
  tab?: 'mcq' | 'cq' | 'stimuli';
  language?: 'BN' | 'EN';
  mode?: 'CREATE_ONLY' | 'UPSERT';
  label?: string;
}

/** Pure conversion, exported for tests. */
export function rowsToBatch(
  tabs: {
    mcq?: Array<{ row: number; data: Row }>;
    cq?: Array<{ row: number; data: Row }>;
    stimuli?: Array<{ row: number; data: Row }>;
  },
  o: Sheet2JsonOptions = {},
): Batch {
  const language = o.language ?? 'BN';
  const records: Record<string, unknown>[] = [];
  (tabs.mcq ?? []).forEach(({ row, data }, i) =>
    records.push(buildMcq(data, `MCQ row ${row}`, i + 1, language)),
  );
  const groups = new Map<string, Array<{ row: number; data: Row }>>();
  let lastKey = '';
  for (const r of tabs.cq ?? []) {
    // one question = one import_key, or the same board/year/subject/paper/q_no; a row with neither continues the previous question
    const d = r.data;
    const k =
      d['import_key'] ||
      (d['q_no']
        ? [d['board'], d['year'], d['subject'], d['paper'], d['q_no']].join('|')
        : lastKey);
    if (!k) throw new CliError(`CQ row ${r.row}: no import_key and no q_no`);
    lastKey = k;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  [...groups.values()].forEach((rows, i) => records.push(buildCq(rows, language, i + 1)));
  const stimuli = (tabs.stimuli ?? []).map(({ row, data }) => {
    if (!data['stimulus_key'] || !data['body'])
      throw new CliError(`stimuli row ${row}: stimulus_key and body are required`);
    const files = (data['image_files'] ?? '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    const alts = (data['image_alt_bn'] ?? '').split(';').map((s) => s.trim());
    return {
      stimulusKey: data['stimulus_key'],
      ...(data['title_bn'] ? { titleBn: data['title_bn'] } : {}),
      body: data['body'],
      ...(files.length
        ? {
            assets: files.map((f, i) => ({
              ref: `file:${f}`,
              file: f,
              ...(alts[i] ? { altBn: alts[i] } : {}),
            })),
          }
        : {}),
    };
  });
  if (records.length === 0) throw new CliError('no question rows found');
  return {
    schemaVersion: '1.0',
    ...(o.label ? { batchLabel: o.label } : {}),
    mode: o.mode ?? 'CREATE_ONLY',
    ...(stimuli.length ? { stimuli } : {}),
    records,
  } as Batch;
}

export async function sheet2jsonCommand(sheet: string, o: Sheet2JsonOptions): Promise<void> {
  const tabs: Parameters<typeof rowsToBatch>[0] = {};
  if (/\.csv$/i.test(sheet)) {
    const tab = o.tab ?? 'mcq';
    const cols = tab === 'cq' ? CQ_COLUMNS : tab === 'stimuli' ? STIMULUS_COLUMNS : MCQ_COLUMNS;
    tabs[tab] = rowsFromCsv(await readFile(sheet, 'utf8'), cols);
  } else {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.readFile(sheet);
    } catch {
      throw new CliError(`Cannot read ${sheet} as .xlsx`);
    }
    for (const tab of ['mcq', 'cq', 'stimuli'] as const) {
      const ws = wb.getWorksheet(TABS[tab]);
      const cols = tab === 'cq' ? CQ_COLUMNS : tab === 'stimuli' ? STIMULUS_COLUMNS : MCQ_COLUMNS;
      if (ws) tabs[tab] = rowsFromSheet(ws, cols);
    }
  }
  const batch = rowsToBatch(tabs, o);
  const out = o.out ?? 'batch.json';
  await writeBatch(out, batch);
  console.log(
    `wrote ${out}: ${batch.records.length} records${batch.stimuli ? `, ${batch.stimuli.length} stimuli` : ''}`,
  );
}
