import { posix } from 'node:path';
import type ExcelJS from 'exceljs';
import { buildTemplate } from '../commands/template';
import { CQ_COLUMNS, MCQ_COLUMNS, STIMULUS_COLUMNS } from '../lib/columns';
import type { Structure } from '../lib/structure';
import {
  bnLabel,
  type DCq,
  type DFigure,
  type DMcq,
  type DStim,
  type Draft,
  type Warn,
} from './build';
import { flagText, type CropFlag } from './crop';

type Row = Record<string, string | number>;

export interface Meta {
  board?: string;
  year?: string;
  subject?: string;
  paper?: string;
  examKind?: string;
  keySource?: string;
}

/** The markdown the import understands: `![Bengali description](asset:file:<path next to the batch>)`. */
const md = (f: DFigure, rel: (f: DFigure) => string) => `![${f.altBn}](asset:file:${rel(f)})`;
const withFigures = (text: string, figs: DFigure[], rel: (f: DFigure) => string) =>
  [text, ...figs.map((f) => md(f, rel))].filter(Boolean).join('\n');
const placed = (figs: DFigure[]) => figs.filter((f) => f.file);

function imageCells(figs: DFigure[], rel: (f: DFigure) => string): Row {
  const p = placed(figs);
  return p.length
    ? { image_files: p.map(rel).join(';'), image_alt_bn: p.map((f) => f.altBn).join(';') }
    : {};
}

function appearance(m: Meta, section: 'MCQ' | 'CQ', q: string | null): Row {
  return {
    ...(m.board ? { board: m.board } : {}),
    ...(m.year ? { year: m.year } : {}),
    ...(m.examKind ? { exam_kind: m.examKind } : {}),
    section,
    ...(q ? { q_no: q } : {}),
    ...(m.subject ? { subject: m.subject } : {}),
    ...(m.paper ? { paper: m.paper } : {}),
  };
}

export function mcqRow(q: DMcq, m: Meta, rel: (f: DFigure) => string): Row {
  const row: Row = {
    import_key: q.key,
    ...appearance(m, 'MCQ', q.number),
    stem: withFigures(
      q.stem,
      q.figures.filter((f) => f.file && f.target.kind === 'stem'),
      rel,
    ),
    mcq_format: q.multiple ? 'বহুপদী' : 'সাধারণ',
    ...(q.stimulusKey ? { stimulus_key: q.stimulusKey, stimulus_order: q.stimulusOrder ?? 1 } : {}),
    ...(q.printedKey !== null && m.keySource ? { key: q.printedKey, key_source: m.keySource } : {}),
    ...imageCells(q.figures, rel),
  };
  q.options.slice(0, 6).forEach((o, i) => {
    const figs = q.figures.filter(
      (f) => f.file && f.target.kind === 'option' && f.target.n === i + 1,
    );
    row[`opt${i + 1}`] = withFigures(o, figs, rel);
  });
  return row;
}

export function cqRows(q: DCq, m: Meta, rel: (f: DFigure) => string): Row[] {
  const stemFigs = q.figures.filter((f) => f.file && f.target.kind === 'stem');
  return q.subs.map((s, i) => {
    const figs = q.figures.filter(
      (f) => f.file && f.target.kind === 'sub' && f.target.label === s.label,
    );
    return {
      import_key: q.key,
      ...appearance(m, 'CQ', q.number),
      stem: i === 0 ? withFigures(q.stem, stemFigs, rel) : '',
      sub_label: bnLabel(s.label),
      sub_prompt: withFigures(s.prompt, figs, rel),
      sub_marks: s.marks ?? '',
      ...(i === 0 ? imageCells(q.figures, rel) : {}),
    };
  });
}

export function stimulusRow(s: DStim, rel: (f: DFigure) => string): Row {
  return {
    stimulus_key: s.key,
    ...(s.title ? { title_bn: s.title } : {}),
    body: withFigures(s.text, placed(s.figures), rel),
    ...imageCells(s.figures, rel),
  };
}

/** Every warning of a figure: the crop flags plus its own. */
export const figureWarnings = (f: DFigure): string[] =>
  f.flags.map((x) => (x in FLAG_LABELS ? flagText(x as CropFlag) : x));
const FLAG_LABELS: Record<string, true> = {
  INVALID_BOX: true,
  OUT_OF_RANGE: true,
  TINY_BOX: true,
  HUGE_BOX: true,
  NARROW: true,
  BLANK_CROP: true,
  OVERLAP: true,
};

export interface Extra {
  model: string;
  failedPages: number[];
  /** page → how the reply was obtained, for the report. */
  pageStatus: Array<{ page: number; status: 'ok' | 'cached' | 'failed'; error?: string }>;
}

export async function buildWorkbook(
  draft: Draft,
  meta: Meta,
  rel: (f: DFigure) => string,
  structure: Structure | null,
  extra: Extra,
): Promise<ExcelJS.Workbook> {
  const wb = await buildTemplate(structure);
  const add = (name: string, cols: Array<{ key: string }>, rows: Row[]) => {
    const ws = wb.getWorksheet(name)!;
    // row 1 = keys, row 2 = labels; the template pre-formats the rows below, so write in place
    rows.forEach((r, i) => {
      const row = ws.getRow(3 + i);
      cols.forEach((c, j) => (row.getCell(j + 1).value = r[c.key] ?? ''));
      row.commit();
    });
  };
  add(
    'MCQ',
    MCQ_COLUMNS,
    draft.mcq.map((q) => mcqRow(q, meta, rel)),
  );
  add(
    'CQ',
    CQ_COLUMNS,
    draft.cq.flatMap((q) => cqRows(q, meta, rel)),
  );
  add(
    'stimuli',
    STIMULUS_COLUMNS,
    draft.stimuli.map((s) => stimulusRow(s, rel)),
  );

  // A review tab that sheet2json ignores: one line per problem.
  const rv = wb.addWorksheet('_extract');
  rv.addRow(['sheet', 'key', 'pages', 'code', 'message']).font = { bold: true };
  const line = (sheet: string, key: string, pages: number[], w: Warn) =>
    rv.addRow([sheet, key, pages.join(','), w.code, w.text]);
  const owners: Array<
    [string, { key: string; pages: number[]; warnings: Warn[]; figures: DFigure[] }]
  > = [
    ...draft.mcq.map((x) => ['MCQ', x] as [string, typeof x]),
    ...draft.cq.map((x) => ['CQ', x] as [string, typeof x]),
    ...draft.stimuli.map((x) => ['stimuli', x] as [string, typeof x]),
  ];
  for (const [sheet, o] of owners) {
    o.warnings.forEach((w) => line(sheet, o.key, o.pages, w));
    for (const f of o.figures)
      for (const t of figureWarnings(f))
        line(sheet, o.key, [f.page], { code: `FIG${f.n}`, text: t });
  }
  for (const w of draft.notes) line('', '', [], w);
  for (const p of extra.pageStatus.filter((x) => x.status === 'failed'))
    line('', '', [p.page], { code: 'PAGE_FAILED', text: p.error ?? 'failed' });
  rv.addRow(['', '', '', 'MODEL', extra.model]);
  rv.getColumn(5).width = 100;
  return wb;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Contact sheet. Images are linked by RELATIVE path (not embedded), so after an operator overwrites a bad crop with a
 * manual screenshot, a browser refresh shows the new file.
 */
export function figuresHtml(
  draft: Draft,
  htmlDir: string,
  fileToHtmlRel: (f: DFigure) => string,
  extra: Extra & { title: string },
): string {
  const cards: string[] = [];
  const owners: Array<{ key: string; pages: number[]; warnings: Warn[]; figures: DFigure[] }> = [
    ...draft.mcq,
    ...draft.cq,
    ...draft.stimuli,
  ];
  for (const o of owners)
    for (const f of o.figures) {
      const warns = [
        ...figureWarnings(f),
        ...(f.file ? [] : ['no crop was made: add this figure by hand']),
      ];
      const target =
        f.target.kind === 'option'
          ? `option ${f.target.n}`
          : f.target.kind === 'sub'
            ? `part ${bnLabel(f.target.label)}`
            : f.target.kind;
      cards.push(`<figure class="${warns.length ? 'warn' : 'ok'}">
  ${f.file ? `<img src="${esc(encodeURI(fileToHtmlRel(f)))}" alt="${esc(f.altBn)}">` : '<div class="none">no image</div>'}
  <figcaption>
    <b>${esc(o.key)}</b> · figure ${f.n} · ${esc(target)} · page ${f.page}<br>
    ${f.width ? `${f.width} × ${f.height} px<br>` : ''}
    alt: ${f.altBn ? esc(f.altBn) : '<i>missing</i>'}<br>
    <code>${esc(f.file ? posix.relative(htmlDir.replace(/\\/g, '/'), f.file.replace(/\\/g, '/')) : '')}</code>
    ${warns.map((w) => `<div class="w">⚠ ${esc(w)}</div>`).join('')}
  </figcaption>
</figure>`);
    }
  const failed = extra.pageStatus.filter((p) => p.status === 'failed');
  return `<!doctype html>
<html lang="bn"><head><meta charset="utf-8"><title>${esc(extra.title)}</title>
<style>
body{font-family:system-ui,"Nirmala UI",sans-serif;margin:1.5rem;background:#fafafa;color:#222}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:1rem}
figure{margin:0;background:#fff;border:2px solid #cfc;border-radius:6px;padding:.5rem}
figure.warn{border-color:#e90}
img{max-width:100%;height:auto;background:#fff;border:1px solid #ddd}
.none{height:120px;display:grid;place-items:center;background:#fee}
figcaption{font-size:.85rem;margin-top:.4rem;word-break:break-all}
.w{color:#a40;margin-top:.2rem}
.fail{background:#fee;padding:.5rem;border-radius:4px}
</style></head><body>
<h1>${esc(extra.title)}</h1>
<p>${cards.length} figure(s). To fix a crop, overwrite the file shown under it with your own screenshot (same name) and refresh this page. To add a missed figure, put its path in the <code>image_files</code> column.</p>
${failed.length ? `<div class="fail">Pages not extracted: ${failed.map((p) => p.page).join(', ')}. Re-run with <code>--resume</code>.</div>` : ''}
<div class="grid">
${cards.join('\n') || '<p>No figures were found.</p>'}
</div>
</body></html>
`;
}
