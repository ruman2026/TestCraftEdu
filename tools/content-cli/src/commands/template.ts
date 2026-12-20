import ExcelJS from 'exceljs';
import { readStructure, type Structure } from '../lib/structure';
import { TABS, TAB_COLUMNS, type Column } from '../lib/columns';

function colLetter(n: number): string {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26))
    s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

function dynamicList(name: string, st: Structure | null): string[] {
  if (!st) return [];
  if (name === 'subject') return st.subjects.map((s) => s.code);
  if (name === 'paper')
    return [...new Set(st.subjects.flatMap((s) => s.papers.map((p) => String(p.paperNo))))];
  if (name === 'body') return ['ALL_BOARDS', ...st.bodies.filter((b) => b !== 'ALL_BOARDS')];
  return st.syllabusVariants;
}

/** Builds the blank team template: MCQ, CQ and stimuli tabs, Bengali + English headers, code dropdowns. */
export async function buildTemplate(structure: Structure | null): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const lists = wb.addWorksheet('lists', { state: 'hidden' });
  let listCol = 0;
  const listRange = (values: readonly string[]): string => {
    listCol++;
    values.forEach((v, i) => (lists.getCell(i + 1, listCol).value = v));
    const l = colLetter(listCol);
    return `lists!$${l}$1:$${l}$${values.length}`;
  };
  const cache = new Map<string, string>();
  const rangeFor = (c: Column): string | null => {
    if (!c.list) return null;
    const values = typeof c.list === 'string' ? dynamicList(c.list, structure) : c.list;
    if (values.length === 0) return null;
    const id = `${typeof c.list === 'string' ? c.list : c.key}:${values.join('|')}`;
    let r = cache.get(id);
    if (!r) cache.set(id, (r = listRange(values)));
    return r;
  };

  for (const tab of ['mcq', 'cq', 'stimuli'] as const) {
    const ws = wb.addWorksheet(TABS[tab]);
    const cols = TAB_COLUMNS[tab];
    ws.addRow(cols.map((c) => c.key)).font = { bold: true };
    ws.addRow(cols.map((c) => c.bn)).font = { italic: true };
    ws.views = [{ state: 'frozen', ySplit: 2 }];
    cols.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.width ?? 16;
      const range = rangeFor(c);
      if (!range) return;
      for (let r = 3; r <= 1002; r++) {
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

export async function templateCommand(opts: { out?: string; structure?: string }): Promise<void> {
  const st = opts.structure ? await readStructure(opts.structure) : null;
  const out = opts.out ?? 'template.xlsx';
  await (await buildTemplate(st)).xlsx.writeFile(out);
  console.log(
    `wrote ${out}${st ? '' : ' (no --structure: subject/paper/body dropdowns are empty)'}`,
  );
}
