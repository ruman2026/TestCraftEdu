import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, posix, relative, resolve } from 'node:path';
import sharp from 'sharp';
import { CliError } from '../lib/batch';
import { loadPrompt } from '../lib/prompts';
import { extractJson, runPool, type Provider, type Sleep } from '../lib/solver';
import { readStructure, type Structure } from '../lib/structure';
import { buildDraft, type DFigure, type Draft, type PageResult } from './build';
import { ExtractCache, sha256, type CacheKey } from './cache';
import { boxFlags, cropFigure, overlapping, type Box2d } from './crop';
import { openPages, parsePages, type PageSource } from './pages';
import { buildWorkbook, figuresHtml, type Extra, type Meta } from './outputs';
import { pageReply } from './schema';
import { visionFromEnv, type VisionExtractor } from './vision';
import { MIN_WIDTH_PX } from '../lib/images';

export interface ExtractOptions {
  out?: string;
  assetsDir?: string;
  reviewHtml?: string;
  board?: string;
  year?: string;
  subject?: string;
  paper?: string;
  section?: 'MCQ' | 'CQ' | 'BOTH';
  examKind?: string;
  structure?: string;
  pages?: string;
  dpi?: number;
  visionMaxPx?: number;
  concurrency?: number;
  delayMs?: number;
  resume?: boolean;
  /** `false` = keep the padded box as is (`--no-trim`). */
  trim?: boolean;
  overwriteFigures?: boolean;
  keySource?: 'BOARD_OFFICIAL' | 'BOOK_KEY' | 'TEAM';
}

export interface ExtractDeps {
  vision: VisionExtractor;
  source: PageSource;
  sleep?: Sleep;
  log?: (s: string) => void;
}

export interface ExtractResult {
  out: string;
  html: string;
  assetsDir: string;
  counts: {
    mcq: number;
    cq: number;
    stimuli: number;
    figures: number;
    flaggedFigures: number;
    warnings: number;
  };
  pages: Extra['pageStatus'];
  failedPages: number[];
}

const sectionHint = (s: 'MCQ' | 'CQ' | 'BOTH') =>
  s === 'MCQ'
    ? 'This paper section has only MCQs.'
    : s === 'CQ'
      ? 'This paper section has only creative questions (CQ).'
      : 'The page may hold MCQs, CQs, or both.';

/** Downscaled copy for the model; crops always come from the full-resolution render. Coordinates are normalized, so this is safe. */
async function forVision(
  png: Buffer,
  maxPx: number,
): Promise<{ data: Buffer; mime: 'image/jpeg' }> {
  const data = await sharp(png)
    .resize({ width: maxPx, height: maxPx, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 92 })
    .toBuffer();
  return { data, mime: 'image/jpeg' };
}

function parseReply(raw: string) {
  const r = pageReply.safeParse(extractJson(raw));
  if (!r.success)
    throw new CliError(
      `reply did not match the page format (${r.error.issues[0]?.path.join('.') || 'root'}: ${r.error.issues[0]?.message ?? 'invalid'})`,
    );
  return r.data;
}

async function exists(p: string): Promise<boolean> {
  return stat(p).then(
    () => true,
    () => false,
  );
}

/** Crops every located figure from a fresh full-resolution render of its page. Never overwrites a file the operator replaced. */
async function cropAll(
  draft: Draft,
  deps: ExtractDeps,
  o: { dpi: number; assetsDir: string; trim: boolean; overwrite: boolean; cache: ExtractCache },
): Promise<void> {
  const owners = [...draft.mcq, ...draft.cq, ...draft.stimuli];
  const byPage = new Map<number, Array<{ key: string; f: DFigure }>>();
  for (const ow of owners)
    for (const f of ow.figures)
      byPage.set(f.page, [...(byPage.get(f.page) ?? []), { key: ow.key, f }]);
  if (!byPage.size) return;
  const written = await o.cache.readFigures();
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    const figs = byPage.get(page)!;
    const ov = overlapping(figs.map(({ f }) => f.box as unknown as Box2d));
    figs.forEach(({ f }, i) => {
      f.flags.push(...boxFlags(f.box));
      if (ov[i]) f.flags.push('OVERLAP');
    });
    if (figs.every(({ f }) => f.flags.includes('INVALID_BOX'))) continue;
    const pageImg = await deps.source.render(page, o.dpi);
    for (const { key, f } of figs) {
      if (f.flags.includes('INVALID_BOX')) continue;
      const name = `${key}-fig${f.n}.png`;
      const path = join(o.assetsDir, name);
      if (!o.overwrite && (await exists(path))) {
        const current = await readFile(path);
        if (written[name] === undefined || written[name] !== sha256(current)) {
          const m = await sharp(current).metadata();
          f.file = path;
          f.width = m.width;
          f.height = m.height;
          f.flags.push(
            'an existing file with this name was kept (you replaced it, or it was not made by this tool): it was not overwritten',
          );
          if ((m.width ?? 0) < MIN_WIDTH_PX) f.flags.push('NARROW');
          continue;
        }
      }
      const c = await cropFigure(pageImg, f.box as unknown as Box2d, { trim: o.trim });
      if (!c) continue;
      await mkdir(o.assetsDir, { recursive: true });
      await writeFile(path, c.data);
      written[name] = sha256(c.data);
      f.file = path;
      f.width = c.width;
      f.height = c.height;
      for (const fl of c.flags) if (!f.flags.includes(fl)) f.flags.push(fl);
    }
  }
  await o.cache.writeFigures(written);
}

function structureNotes(draft: Draft, st: Structure | null, o: ExtractOptions): void {
  if (!st || !o.subject) return;
  const subj = st.subjects.find((s) => s.code === o.subject!.toUpperCase());
  if (!subj)
    draft.notes.push({
      code: 'UNKNOWN_SUBJECT',
      text: `--subject ${o.subject} is not in the structure file`,
    });
  else if (o.paper && !subj.papers.some((p) => String(p.paperNo) === o.paper))
    draft.notes.push({
      code: 'UNKNOWN_PAPER',
      text: `--paper ${o.paper} is not listed for ${subj.code}`,
    });
  if (
    o.board &&
    o.board.toUpperCase() !== 'ALL_BOARDS' &&
    !st.bodies.includes(o.board.toUpperCase())
  )
    draft.notes.push({
      code: 'UNKNOWN_BODY',
      text: `--board ${o.board} is not in the structure file`,
    });
}

export async function runExtract(o: ExtractOptions, deps: ExtractDeps): Promise<ExtractResult> {
  const out = resolve(o.out ?? 'draft.xlsx');
  const outDir = dirname(out);
  const assetsDir = resolve(o.assetsDir ?? join(outDir, 'assets'));
  const html = resolve(o.reviewHtml ?? join(outDir, 'figures-review.html'));
  const dpi = o.dpi ?? 250;
  const section = o.section ?? 'BOTH';
  const visionMaxPx = o.visionMaxPx ?? 2200;
  const log = deps.log ?? (() => {});
  const prompt = loadPrompt('extract-page.md');
  const selected = parsePages(o.pages, deps.source.count);
  const structure = o.structure ? await readStructure(o.structure) : null;
  const cache = new ExtractCache(outDir, deps.source.inputSha);
  const meta: Meta = {
    board: o.board,
    year: o.year,
    subject: o.subject,
    paper: o.paper,
    examKind: o.examKind,
    keySource: o.keySource,
  };

  const results: PageResult[] = [];
  const pageStatus: Extra['pageStatus'] = [];
  await runPool(
    selected,
    { concurrency: o.concurrency ?? 1, delayMs: o.delayMs ?? 6000, sleep: deps.sleep },
    async (page) => {
      const key: CacheKey = {
        inputSha: deps.source.inputSha,
        page,
        dpi,
        model: deps.vision.label,
        promptVersion: prompt.id,
        visionMaxPx,
        section,
      };
      try {
        if (o.resume) {
          const raw = await cache.get(key);
          if (raw) {
            try {
              results.push({ page, reply: parseReply(raw) });
              pageStatus.push({ page, status: 'cached' });
              log(`page ${page}: cached`);
              return;
            } catch {
              // a cached reply that no longer parses is a miss
            }
          }
        }
        const img = await forVision(await deps.source.render(page, dpi), visionMaxPx);
        const context = [
          `Page ${page} of ${deps.source.count}.`,
          [
            o.board && `Board: ${o.board}`,
            o.year && `Year: ${o.year}`,
            o.subject && `Subject: ${o.subject}`,
            o.paper && `Paper: ${o.paper}`,
          ]
            .filter(Boolean)
            .join(', '),
          sectionHint(section),
        ]
          .filter(Boolean)
          .join('\n');
        const raw = await deps.vision.extractPage({
          system: prompt.text,
          text: context,
          image: img,
        });
        const reply = parseReply(raw); // only a reply that parses is checkpointed
        await cache.put(key, raw);
        results.push({ page, reply });
        pageStatus.push({ page, status: 'ok' });
        log(`page ${page}: extracted`);
      } catch (e) {
        pageStatus.push({
          page,
          status: 'failed',
          error: e instanceof Error ? e.message : String(e),
        });
        log(`page ${page}: FAILED (${e instanceof Error ? e.message : String(e)})`);
      }
    },
  );
  pageStatus.sort((a, b) => a.page - b.page);
  const failedPages = pageStatus.filter((p) => p.status === 'failed').map((p) => p.page);

  const draft = buildDraft(results, {
    board: o.board,
    year: o.year,
    subject: o.subject,
    paper: o.paper,
    inputSha: deps.source.inputSha,
    keySource: o.keySource,
  });
  structureNotes(draft, structure, o);
  await cropAll(draft, deps, {
    dpi,
    assetsDir,
    trim: o.trim !== false,
    overwrite: !!o.overwriteFigures,
    cache,
  });

  const extra: Extra = { model: deps.vision.label, failedPages, pageStatus };
  const relToOut = (f: DFigure) => posix.normalize(relative(outDir, f.file!).replace(/\\/g, '/'));
  await mkdir(outDir, { recursive: true });
  await (await buildWorkbook(draft, meta, relToOut, structure, extra)).xlsx.writeFile(out);
  const htmlDir = dirname(html);
  await mkdir(htmlDir, { recursive: true });
  await writeFile(
    html,
    figuresHtml(draft, htmlDir, (f) => relative(htmlDir, f.file!).replace(/\\/g, '/'), {
      ...extra,
      title: `Figures to review: ${o.board ?? ''} ${o.year ?? ''} ${o.subject ?? ''}`.trim(),
    }),
  );

  const owners = [...draft.mcq, ...draft.cq, ...draft.stimuli];
  const figures = owners.flatMap((x) => x.figures);
  return {
    out,
    html,
    assetsDir,
    counts: {
      mcq: draft.mcq.length,
      cq: draft.cq.length,
      stimuli: draft.stimuli.length,
      figures: figures.length,
      flaggedFigures: figures.filter((f) => f.flags.length || !f.file).length,
      warnings: owners.reduce((n, x) => n + x.warnings.length, 0) + draft.notes.length,
    },
    pages: pageStatus,
    failedPages,
  };
}

export interface ExtractCommandOptions extends Omit<
  ExtractOptions,
  'dpi' | 'visionMaxPx' | 'concurrency' | 'delayMs'
> {
  provider?: Provider;
  dpi?: number | string;
  visionMaxPx?: number | string;
  concurrency?: number | string;
  delayMs?: number | string;
}

export async function extractCommand(input: string, o: ExtractCommandOptions): Promise<void> {
  const section = (o.section ?? 'BOTH').toString().toUpperCase();
  if (!['MCQ', 'CQ', 'BOTH'].includes(section))
    throw new CliError('--section must be MCQ, CQ or BOTH');
  if (o.keySource && !['BOARD_OFFICIAL', 'BOOK_KEY', 'TEAM'].includes(o.keySource))
    throw new CliError('--key-source must be BOARD_OFFICIAL, BOOK_KEY or TEAM');
  const num = (v: number | string | undefined, d: number, name: string) => {
    const n = v === undefined ? d : Number(v);
    if (!Number.isFinite(n) || n < 0) throw new CliError(`${name} must be a number`);
    return n;
  };
  const vision = visionFromEnv(o.provider ?? 'openai-compat', process.env);
  const source = await openPages(input);
  try {
    const r = await runExtract(
      {
        ...o,
        section: section as 'MCQ' | 'CQ' | 'BOTH',
        dpi: num(o.dpi, 250, '--dpi'),
        visionMaxPx: num(o.visionMaxPx, 2200, '--vision-max-px'),
        concurrency: Math.max(1, num(o.concurrency, 1, '--concurrency')),
        delayMs: num(o.delayMs, 6000, '--delay-ms'),
      },
      { vision, source, log: (s) => console.log(s) },
    );
    const c = r.counts;
    console.log(
      `\nwrote ${r.out}: ${c.mcq} MCQ, ${c.cq} CQ, ${c.stimuli} passages, ${c.figures} figures (${c.flaggedFigures} need a look), ${c.warnings} warnings (see the _extract tab)`,
    );
    console.log(`figures review: ${r.html}\nfigure files:   ${r.assetsDir}`);
    console.log(
      'next: keep the sheet and the assets folder together, then `content-cli sheet2json` with -o in the same folder.',
    );
    if (r.failedPages.length)
      throw new CliError(
        `pages not extracted: ${r.failedPages.join(', ')}. Re-run the same command with --resume to retry only those.`,
        1,
      );
  } finally {
    await source.close();
  }
}
