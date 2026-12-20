/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at loosely typed JSON */
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildExport } from '../commands/export';
import { normalizeBatch } from '../commands/normalize';
import { sheet2jsonCommand } from '../commands/sheet2json';
import { validateBatch } from '../commands/validate';
import { readBatch, writeBatch } from '../lib/batch';
import { buildDraft, parseKey, stitch, type PageResult } from './build';
import { boxFlags, boxToPixels, cropFigure, iou, overlapping } from './crop';
import { openPages, parsePages, type PageSource } from './pages';
import { figuresHtml } from './outputs';
import { pageReply } from './schema';
import { runExtract } from './extract';
import { OpenAiCompatVision, visionFromEnv, type VisionExtractor } from './vision';

let dir: string;
beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'cx-'))));
afterAll(async () => rm(dir, { recursive: true, force: true }));

// ───────── fixtures ─────────
/** 1000×1400 white page with a black block exactly where box [300,200,600,700] says (0–1000 scale: y 300–600, x 200–700 → px y 420–840, x 200–700). */
const pagePng = (blockWidthFraction = 0.5) =>
  sharp({ create: { width: 1000, height: 1400, channels: 3, background: '#ffffff' } })
    .composite([
      {
        input: {
          create: {
            width: Math.round(1000 * blockWidthFraction),
            height: 420,
            channels: 3,
            background: '#000000',
          },
        },
        left: 200,
        top: 420,
      },
    ])
    .png()
    .toBuffer();

class FakeVision implements VisionExtractor {
  calls: Array<{ page: number; text: string; image: Buffer }> = [];
  failPages = new Set<number>();
  constructor(
    public label: string,
    private readonly replies: Record<number, unknown>,
  ) {}
  async extractPage(req: Parameters<VisionExtractor['extractPage']>[0]): Promise<string> {
    const page = Number(/Page (\d+) of/.exec(req.text)![1]);
    this.calls.push({ page, text: req.text, image: req.image.data });
    if (this.failPages.has(page)) throw new Error('HTTP 429');
    return '```json\n' + JSON.stringify(this.replies[page] ?? { items: [] }) + '\n```';
  }
}

const fig = (over: Record<string, unknown> = {}) => ({
  box_2d: [300, 200, 600, 700],
  altBn: 'একটি বৈদ্যুতিক বর্তনী',
  target: 'stem',
  ...over,
});
const mcq = (over: Record<string, unknown> = {}) => ({
  kind: 'MCQ',
  number: '১',
  stem: '১। বলের একক কী?',
  options: ['ক) নিউটন', 'খ) জুল', 'গ) ওয়াট', 'ঘ) পাস্কাল'],
  figures: [],
  ...over,
});
const cq = (over: Record<string, unknown> = {}) => ({
  kind: 'CQ',
  number: '২',
  stem: 'উদ্দীপক: একটি বর্তনী',
  figures: [fig()],
  subQuestions: [
    { label: 'ক', prompt: 'বল কী?', marks: 1 },
    { label: 'খ', prompt: 'বেগ কত?', marks: 2 },
    { label: 'গ', prompt: 'ব্যাখ্যা করো', marks: 3 },
    { label: 'ঘ', prompt: 'বিশ্লেষণ করো', marks: 4 },
  ],
  ...over,
});

/** A page source over in-memory PNGs (no PDF needed). */
const memSource = (pages: Buffer[], sha = 'a'.repeat(64)): PageSource => ({
  inputSha: sha,
  count: pages.length,
  render: async (p) => pages[p - 1]!,
  close: async () => {},
});

// ───────── coordinates and crops ─────────
describe('boxes → pixels', () => {
  it('converts 0–1000 [ymin,xmin,ymax,xmax] to pixels on the page, with padding and clamping', () => {
    expect(boxToPixels([100, 200, 300, 400], 1000, 2000, 0)).toEqual({
      left: 200,
      top: 200,
      width: 200,
      height: 400,
    });
    // 1.5% of the box size on every side
    expect(boxToPixels([100, 200, 300, 400], 1000, 2000, 0.015)).toEqual({
      left: 197,
      top: 194,
      width: 206,
      height: 412,
    });
    // clamped to the page, never negative or beyond
    expect(boxToPixels([-30, -30, 1030, 1030], 800, 600)).toEqual({
      left: 0,
      top: 0,
      width: 800,
      height: 600,
    });
  });
  it('is null for an unusable box', () => {
    expect(boxToPixels([500, 500, 400, 600], 100, 100)).toBeNull();
    expect(boxToPixels([0, 0, Number.NaN, 5], 100, 100)).toBeNull();
  });
  it('flags invalid, out-of-range, tiny and huge boxes', () => {
    expect(boxFlags([500, 500, 400, 600])).toEqual(['INVALID_BOX']);
    expect(boxFlags([10, 10, 20])).toEqual(['INVALID_BOX']);
    expect(boxFlags([-100, 0, 500, 500])).toContain('OUT_OF_RANGE');
    expect(boxFlags([-10, 0, 500, 500])).not.toContain('OUT_OF_RANGE'); // inside the 20-unit tolerance
    expect(boxFlags([100, 100, 110, 110])).toContain('TINY_BOX');
    expect(boxFlags([0, 0, 1000, 990])).toContain('HUGE_BOX');
    expect(boxFlags([300, 200, 600, 700])).toEqual([]);
  });
  it('finds overlapping boxes by IoU > 0.5', () => {
    expect(iou([0, 0, 100, 100], [0, 0, 100, 100])).toBe(1);
    expect(iou([0, 0, 100, 100], [200, 200, 300, 300])).toBe(0);
    expect(
      overlapping([
        [0, 0, 100, 100],
        [10, 10, 100, 100],
        [500, 500, 600, 600],
      ]),
    ).toEqual([true, true, false]);
  });
});

describe('cropFigure (sharp)', () => {
  it('cuts the figure, trims the outer white space and gives back a small even margin', async () => {
    const page = await pagePng();
    const loose = await cropFigure(page, [250, 150, 650, 750], { trim: false });
    const tight = await cropFigure(page, [250, 150, 650, 750], { trim: true });
    expect(loose!.width).toBeGreaterThan(tight!.width);
    // the black block is 500×420; trim leaves it plus an 8 px margin each side
    expect(tight).toMatchObject({ width: 516, height: 436, flags: [] });
    const { data } = await sharp(tight!.data).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBe(255); // margin is white
  });

  it('flags a crop under 300 px wide, a blank crop, and returns null for an invalid box', async () => {
    const page = await pagePng(0.2); // 200 px wide block
    expect((await cropFigure(page, [300, 200, 600, 400]))!.flags).toContain('NARROW');
    const blank = await cropFigure(page, [0, 600, 100, 900]); // all white
    expect(blank!.flags).toContain('BLANK_CROP');
    expect(await cropFigure(page, [600, 500, 300, 100])).toBeNull();
  });

  it('is deterministic: the same input gives byte-identical files', async () => {
    const page = await pagePng();
    const a = await cropFigure(page, [300, 200, 600, 700]);
    const b = await cropFigure(page, [300, 200, 600, 700]);
    expect(a!.data.equals(b!.data)).toBe(true);
  });
});

describe('--pages', () => {
  it('parses lists and ranges, clamps to the page count, and rejects nonsense', () => {
    expect(parsePages(undefined, 3)).toEqual([1, 2, 3]);
    expect(parsePages('1-2,5', 10)).toEqual([1, 2, 5]);
    expect(parsePages('8-', 10)).toEqual([8, 9, 10]);
    expect(parsePages('2-99', 4)).toEqual([2, 3, 4]);
    expect(() => parsePages('x', 4)).toThrow('--pages');
    expect(() => parsePages('9', 4)).toThrow('selects no page');
  });
});

// ───────── model reply → draft ─────────
const parsed = (items: unknown[]) => pageReply.parse({ items });
const pr = (page: number, items: unknown[]): PageResult => ({ page, reply: parsed(items) });
const ctx = { board: 'DHAKA', year: '2023', subject: 'PHY', paper: '1', inputSha: 'f'.repeat(64) };

describe('stitching across a page break', () => {
  it('joins when the cut item is the last on its page', () => {
    const { items, notes } = stitch([
      pr(1, [
        cq({
          subQuestions: [{ label: 'ক', prompt: 'বল কী?', marks: 1 }],
          continuesOnNextPage: true,
          figures: [fig()],
        }),
      ]),
      pr(2, [
        {
          kind: 'CQ',
          stem: '',
          subQuestions: [
            { label: 'খ', prompt: 'বেগ কত?', marks: 2 },
            { label: 'গ', prompt: 'ব্যাখ্যা', marks: 3 },
          ],
          continuesFromPreviousPage: true,
          figures: [fig({ target: 'stem' })],
        },
      ]),
    ]);
    expect(notes).toEqual([]);
    expect(items).toHaveLength(1);
    const it = items[0] as any;
    expect(it.pages).toEqual([1, 2]);
    expect(it.subQuestions.map((s: any) => s.label)).toEqual(['ক', 'খ', 'গ']);
    expect(it.figs.map((f: any) => f.page)).toEqual([1, 2]);
  });

  it('joins a MCQ whose options continue on the next page', () => {
    const { items } = stitch([
      pr(1, [mcq({ number: '৩', options: ['ক) এক', 'খ) দুই'], continuesOnNextPage: true })]),
      pr(2, [
        {
          kind: 'MCQ',
          stem: '',
          options: ['গ) তিন', 'ঘ) চার'],
          continuesFromPreviousPage: true,
          figures: [],
        },
      ]),
    ]);
    expect(items).toHaveLength(1);
    expect((items[0] as any).options).toHaveLength(4);
  });

  it('does not join across a missing page (failed or not selected) and says so', () => {
    const { items, notes } = stitch([
      pr(1, [mcq({ continuesOnNextPage: true })]),
      pr(3, [
        {
          kind: 'MCQ',
          stem: 'বাকিটা',
          options: ['গ) তিন'],
          continuesFromPreviousPage: true,
          figures: [],
        },
      ]),
    ]);
    expect(items).toHaveLength(2);
    expect(notes.map((n) => n.code)).toEqual(
      expect.arrayContaining(['CONTINUATION_ORPHAN', 'TRUNCATED']),
    );
  });
});

describe('buildDraft', () => {
  it('cleans numbers and labels, makes the same keys sheet2json would, and flags what it cannot know', () => {
    const d = buildDraft(
      [pr(1, [mcq(), cq({ subQuestions: [{ label: 'ক', prompt: 'বল কী?', marks: null }] })])],
      ctx,
    );
    const m = d.mcq[0]!;
    expect(m.key).toBe('dhaka-2023-phy-1-mcq-1'); // Bengali digit → ASCII, same slug rule as sheet2json
    expect(m.stem).toBe('বলের একক কী?'); // "১।" removed
    expect(m.options).toEqual(['নিউটন', 'জুল', 'ওয়াট', 'পাস্কাল']); // labels removed
    expect(m.printedKey).toBeNull();
    const c = d.cq[0]!;
    expect(c.key).toBe('dhaka-2023-phy-1-cq-2');
    expect(c.subs[0]).toMatchObject({ label: 'KA', marks: null });
    expect(c.warnings.map((w) => w.code)).toContain('SUB_MARKS_MISSING'); // marks are never guessed
  });

  it('printed keys: ignored without --key-source, filled with it; an answer table fills by number; conflicts blank the key', () => {
    const items = [
      mcq({ printedKey: 'খ' }),
      mcq({ number: '২' }),
      mcq({ number: '৩', printedKey: 'ক' }),
    ];
    const table = {
      kind: 'ANSWER_KEY',
      entries: [
        { number: '২', key: 'ঘ' },
        { number: '৩', key: 'গ' },
        { number: '৯৯', key: 'ক' },
      ],
    };
    const off = buildDraft([pr(1, items), pr(2, [table])], ctx);
    expect(off.mcq.map((m) => m.printedKey)).toEqual([null, null, null]);
    expect(off.mcq[0]!.warnings.map((w) => w.code)).toContain('PRINTED_KEY_IGNORED');
    const on = buildDraft([pr(1, items), pr(2, [table])], { ...ctx, keySource: 'BOARD_OFFICIAL' });
    expect(on.mcq.map((m) => m.printedKey)).toEqual([2, 4, null]); // #3: page says ক, table says গ → conflict, blank
    expect(on.mcq[2]!.warnings.map((w) => w.code)).toContain('PRINTED_KEY_CONFLICT');
    expect(on.notes.map((n) => n.code)).toContain('ANSWER_TABLE_UNMATCHED');
  });

  it('shared passages become stimuli with gap-free order; an unknown ref falls back with a warning', () => {
    const d = buildDraft(
      [
        pr(1, [
          { kind: 'STIMULUS', ref: 'S1', text: 'অনুচ্ছেদ', figures: [] },
          mcq({ number: '১', stimulusRef: 'S1' }),
          mcq({ number: '২', stimulusRef: 'S1' }),
          { kind: 'STIMULUS', ref: 'S2', text: 'আরেকটি', figures: [] },
          mcq({ number: '৩', stimulusRef: 'S9' }),
        ]),
        pr(2, [mcq({ number: '৪', stimulusFromPreviousPage: true })]),
      ],
      ctx,
    );
    expect(d.stimuli.map((s) => s.key)).toEqual([
      'dhaka-2023-phy-1-stim-1',
      'dhaka-2023-phy-1-stim-2',
    ]);
    expect(d.mcq.map((m) => [m.stimulusKey, m.stimulusOrder])).toEqual([
      ['dhaka-2023-phy-1-stim-1', 1],
      ['dhaka-2023-phy-1-stim-1', 2],
      ['dhaka-2023-phy-1-stim-2', 1],
      ['dhaka-2023-phy-1-stim-2', 2],
    ]);
    expect(d.mcq[2]!.warnings.map((w) => w.code)).toContain('STIMULUS_REF_FALLBACK');
  });

  it('flags an unused passage', () => {
    const d = buildDraft(
      [pr(1, [{ kind: 'STIMULUS', ref: 'S1', text: 'অনুচ্ছেদ', figures: [] }, mcq()])],
      ctx,
    );
    expect(d.stimuli[0]!.warnings.map((w) => w.code)).toContain('STIMULUS_UNUSED');
  });

  it('flags Bijoy output, broken KaTeX/mhchem, duplicate numbers, a multiple-completion stem, bad figure targets', () => {
    const d = buildDraft(
      [
        pr(1, [
          mcq({ number: '১', stem: 'AvgvK‡K ‡`Lvi Rb¨ Kv‡Q Avmyb' }),
          mcq({ number: '১', stem: 'মান $\\frac{1$ এবং $\\ce{^^}$' }),
          mcq({
            number: '২',
            stem: 'ক্ষেত্রে—\ni. ত্বরণ\nii. বেগ\nকোনটি সঠিক?',
            figures: [fig({ target: 'option:9' }), fig({ target: 'banana', altBn: '' })],
          }),
        ]),
      ],
      ctx,
    );
    expect(d.mcq[0]!.warnings.map((w) => w.code)).toContain('BIJOY_DETECTED');
    expect(d.mcq[1]!.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['KATEX_PARSE', 'NUMBER_DUPLICATE']),
    );
    expect(d.mcq[1]!.key).toBe('dhaka-2023-phy-1-mcq-1-dup2');
    expect(d.mcq[2]!.multiple).toBe(true);
    expect(d.mcq[2]!.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['TARGET_DEFAULTED', 'ALT_MISSING']),
    );
    expect(d.mcq[2]!.figures.map((f) => f.target.kind)).toEqual(['stem', 'stem']);
  });

  it('numbers figures per owner by page then position', () => {
    const d = buildDraft(
      [
        pr(1, [
          mcq({
            figures: [fig({ box_2d: [700, 100, 900, 600] }), fig({ box_2d: [100, 100, 300, 600] })],
          }),
        ]),
      ],
      ctx,
    );
    expect(d.mcq[0]!.figures.map((f) => [f.n, f.box[0]])).toEqual([
      [1, 100],
      [2, 700],
    ]);
  });

  it('parseKey accepts Bengali letters, a–d and digits only', () => {
    expect([
      parseKey('ক'),
      parseKey('(খ)'),
      parseKey('c'),
      parseKey('৪'),
      parseKey('7'),
      parseKey('x'),
      parseKey(null),
    ]).toEqual([1, 2, 3, 4, null, null, null]);
  });
});

// ───────── the whole command with a fake vision model ─────────
describe('extract (fake vision, no network)', () => {
  const replies = {
    1: { items: [mcq({ figures: [fig({ target: 'stem' })] })] },
    2: {
      items: [
        cq(),
        mcq({
          number: '৩',
          stem: '৩। ছবিটি কীসের?',
          options: ['ক) ক', 'খ) খ'],
          figures: [fig({ target: 'option:2', box_2d: [100, 100, 400, 600] })],
        }),
      ],
    },
  };
  const opts = (name: string, extra: Record<string, unknown> = {}) => ({
    out: join(dir, name, 'draft.xlsx'),
    board: 'DHAKA',
    year: '2023',
    subject: 'PHY',
    paper: '1',
    delayMs: 0,
    ...extra,
  });

  it('writes the draft workbook, the figure files and a review page that links them by relative path', async () => {
    const pages = [await pagePng(), await pagePng()];
    const v = new FakeVision('fake:vision', replies);
    const r = await runExtract(opts('e1'), { vision: v, source: memSource(pages) });
    expect(r.failedPages).toEqual([]);
    expect(r.counts).toMatchObject({ mcq: 2, cq: 1, figures: 3 });

    const files = (await readdir(join(dir, 'e1', 'assets'))).sort();
    expect(files).toEqual([
      'dhaka-2023-phy-1-cq-2-fig1.png',
      'dhaka-2023-phy-1-mcq-1-fig1.png',
      'dhaka-2023-phy-1-mcq-3-fig1.png',
    ]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(r.out);
    expect(wb.worksheets.map((w) => w.name)).toEqual(
      expect.arrayContaining(['MCQ', 'CQ', 'stimuli', '_extract']),
    );
    const row = (sheet: string, n: number) => {
      const ws = wb.getWorksheet(sheet)!;
      const head = (ws.getRow(1).values as string[]).slice(1);
      return Object.fromEntries(
        head.map((h, i) => [h, String(ws.getRow(n).getCell(i + 1).value ?? '')]),
      );
    };
    const m1 = row('MCQ', 3);
    expect(m1).toMatchObject({
      import_key: 'dhaka-2023-phy-1-mcq-1',
      section: 'MCQ',
      q_no: '1',
      board: 'DHAKA',
      image_files: 'assets/dhaka-2023-phy-1-mcq-1-fig1.png',
      image_alt_bn: 'একটি বৈদ্যুতিক বর্তনী',
      key: '',
    });
    expect(m1['stem']).toBe(
      'বলের একক কী?\n![একটি বৈদ্যুতিক বর্তনী](asset:file:assets/dhaka-2023-phy-1-mcq-1-fig1.png)',
    );
    expect(row('MCQ', 4)['opt2']).toBe(
      'খ\n![একটি বৈদ্যুতিক বর্তনী](asset:file:assets/dhaka-2023-phy-1-mcq-3-fig1.png)',
    );
    expect(row('CQ', 3)).toMatchObject({
      import_key: 'dhaka-2023-phy-1-cq-2',
      sub_label: 'ক',
      sub_marks: '1',
    });
    expect(row('CQ', 6)).toMatchObject({ sub_label: 'ঘ', sub_marks: '4' });

    const html = await readFile(r.html, 'utf8');
    expect(html).toContain('src="assets/dhaka-2023-phy-1-mcq-1-fig1.png"'); // relative link, not base64
    expect(html).not.toContain('data:image');
    expect(html).toContain('dhaka-2023-phy-1-cq-2');
    expect(html).toMatch(/page 2/);
  });

  it('sends one request per page with the page context and a downscaled image', async () => {
    const v = new FakeVision('fake:vision', replies);
    await runExtract(opts('e2', { section: 'MCQ', visionMaxPx: 500 }), {
      vision: v,
      source: memSource([await pagePng(), await pagePng()]),
    });
    expect(v.calls.map((c) => c.page).sort()).toEqual([1, 2]);
    expect(v.calls[0]!.text).toContain('Subject: PHY');
    expect(v.calls[0]!.text).toContain('only MCQs');
    expect((await sharp(v.calls[0]!.image).metadata()).height).toBe(500);
  });

  it('feeds sheet2json → normalize → validate cleanly, and export accepts the crops', async () => {
    const d = join(dir, 'e3');
    const r = await runExtract(opts('e3'), {
      vision: new FakeVision('fake:vision', replies),
      source: memSource([await pagePng(), await pagePng()]),
    });
    const batchPath = join(d, 'batch.json');
    await sheet2jsonCommand(r.out, { out: batchPath });
    const batch = await readBatch(batchPath);
    normalizeBatch(batch);
    const rep = validateBatch(batch, { assetDir: d });
    // MCQs are clean; the only errors are the CQ answers the paper does not contain (they come later, by design)
    const errors = rep.records.flatMap((x) =>
      x.messages.filter((m) => m.level === 'ERROR').map((m) => `${x.importKey}:${m.code}`),
    );
    expect([...new Set(errors)]).toEqual(['dhaka-2023-phy-1-cq-2:CQ_SUBQ_MISSING_ANSWER']);
    expect(errors).toHaveLength(4);
    // the MCQs carry no key: they are keyless, which is what the rest of the pipeline expects
    expect((batch.records[0] as any).answer).toEqual({ correctOption: 1, keySource: 'NONE' });

    // export's image checks (>= 300 px, Bengali alt text) pass on the crops once a person confirms the keys
    const mcqOnly = {
      ...batch,
      records: batch.records.filter((x: any) => x.type === 'MCQ'),
    } as any;
    for (const rec of mcqOnly.records) {
      rec.answer = { correctOption: 1, keySource: 'TEAM' };
      rec.triage = {
        status: 'NOT_RUN',
        humanCheckedBy: 'রহিম',
        humanCheckedAt: '2026-01-01T00:00:00.000Z',
      };
    }
    await writeBatch(batchPath, mcqOnly);
    const ex = await buildExport(mcqOnly, { assetDir: d });
    expect(ex.counts.images).toBe(2);
  });

  it('checkpoints per page: a rate-limited page does not lose the others, and --resume asks only for what is missing', async () => {
    const pages = [await pagePng(), await pagePng()];
    const v = new FakeVision('fake:vision', replies);
    v.failPages.add(2);
    const first = await runExtract(opts('e4'), { vision: v, source: memSource(pages) });
    expect(first.failedPages).toEqual([2]);
    expect(first.pages.map((p) => p.status)).toEqual(['ok', 'failed']);
    expect((await stat(first.out)).size).toBeGreaterThan(0); // the partial draft is still written
    expect(await readFile(first.html, 'utf8')).toContain('Pages not extracted: 2');
    expect(v.calls.map((c) => c.page).sort()).toEqual([1, 2]);

    v.failPages.clear();
    v.calls = [];
    const second = await runExtract(opts('e4', { resume: true }), {
      vision: v,
      source: memSource(pages),
    });
    expect(second.failedPages).toEqual([]);
    expect(second.pages.map((p) => p.status)).toEqual(['cached', 'ok']);
    expect(v.calls.map((c) => c.page)).toEqual([2]); // page 1 was not asked again
    expect(second.counts).toMatchObject({ mcq: 2, cq: 1 });

    // without --resume everything is asked again; another model label is a cache miss
    v.calls = [];
    await runExtract(opts('e4'), { vision: v, source: memSource(pages) });
    expect(v.calls).toHaveLength(2);
    v.calls = [];
    v.label = 'fake:other-model';
    await runExtract(opts('e4', { resume: true }), { vision: v, source: memSource(pages) });
    expect(v.calls).toHaveLength(2);
  });

  it('keeps the cache inside the output folder and git-ignored', async () => {
    await runExtract(opts('e5'), {
      vision: new FakeVision('fake:vision', replies),
      source: memSource([await pagePng(), await pagePng()]),
    });
    const root = join(dir, 'e5', '.extract-cache');
    expect(await readFile(join(root, '.gitignore'), 'utf8')).toBe('*\n');
    const sub = (await readdir(root)).filter((x) => !x.startsWith('.'));
    expect(sub).toHaveLength(1);
    expect((await readdir(join(root, sub[0]!))).sort()).toEqual([
      'figures.json',
      'page-0001.json',
      'page-0002.json',
    ]);
  });

  it('never overwrites a crop the operator replaced by hand (unless told to)', async () => {
    const pages = [await pagePng(), await pagePng()];
    const v = new FakeVision('fake:vision', replies);
    await runExtract(opts('e6'), { vision: v, source: memSource(pages) });
    const target = join(dir, 'e6', 'assets', 'dhaka-2023-phy-1-mcq-1-fig1.png');
    const manual = await sharp({
      create: { width: 640, height: 480, channels: 3, background: '#00f' },
    })
      .png()
      .toBuffer();
    await writeFile(target, manual);

    const again = await runExtract(opts('e6', { resume: true }), {
      vision: v,
      source: memSource(pages),
    });
    expect((await readFile(target)).equals(manual)).toBe(true);
    expect(await readFile(again.html, 'utf8')).toContain('was kept');
    expect(await readFile(again.html, 'utf8')).toContain('640 × 480');

    await runExtract(opts('e6', { resume: true, overwriteFigures: true }), {
      vision: v,
      source: memSource(pages),
    });
    expect((await readFile(target)).equals(manual)).toBe(false);
  });

  it('a figure with an unusable box gets no file but is reported; --no-trim keeps the padded box', async () => {
    const bad = { items: [mcq({ figures: [fig({ box_2d: [600, 500, 300, 100] })] })] };
    const r = await runExtract(opts('e7'), {
      vision: new FakeVision('f', { 1: bad }),
      source: memSource([await pagePng()]),
    });
    expect(r.counts.flaggedFigures).toBe(1);
    expect(await readdir(join(dir, 'e7')).then((x) => x.includes('assets'))).toBe(false);
    expect(await readFile(r.html, 'utf8')).toContain('no crop was made');

    // a box with white space around the block, so trimming changes the width
    const roomy = { 1: { items: [mcq({ figures: [fig({ box_2d: [250, 100, 650, 800] })] })] } };
    const trimmed = await runExtract(opts('e8'), {
      vision: new FakeVision('f', roomy),
      source: memSource([await pagePng()]),
    });
    const loose = await runExtract(opts('e9', { trim: false }), {
      vision: new FakeVision('f', roomy),
      source: memSource([await pagePng()]),
    });
    const w = async (d: string) =>
      (await sharp(join(dir, d, 'assets', 'dhaka-2023-phy-1-mcq-1-fig1.png')).metadata()).width!;
    expect(await w('e9')).toBeGreaterThan(await w('e8'));
    expect(trimmed.counts.figures).toBe(loose.counts.figures);
  });

  it('a reply that is not the page format fails that page only', async () => {
    const v = new FakeVision('f', {
      1: { items: [{ kind: 'MCQ', options: 'nope' }] },
      2: replies[2],
    });
    const r = await runExtract(opts('e10'), {
      vision: v,
      source: memSource([await pagePng(), await pagePng()]),
    });
    expect(r.failedPages).toEqual([1]);
    expect(r.pages[0]!.error).toContain('page format');
    expect(r.counts.cq).toBe(1);
  });
});

// ───────── review page ─────────
describe('figuresHtml', () => {
  it('escapes everything it prints', () => {
    const f = {
      page: 1,
      box: [0, 0, 1, 1],
      altBn: '<script>alert(1)</script>',
      target: { kind: 'stem' as const },
      n: 1,
      flags: [],
      file: join(dir, 'x.png'),
      width: 400,
      height: 300,
    };
    const draft = {
      mcq: [{ kind: 'MCQ', key: 'k"><b>', pages: [1], figures: [f], warnings: [] }],
      cq: [],
      stimuli: [],
      notes: [],
    } as any;
    const html = figuresHtml(draft, dir, () => 'x.png', {
      model: 'm',
      failedPages: [],
      pageStatus: [],
      title: 'T<img>',
    });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('k"><b>');
    expect(html).not.toContain('<img>');
  });
});

// ───────── vision adapter ─────────
describe('vision adapter', () => {
  it('posts the image as a data URI next to the page context, and retries like the text solver', async () => {
    let body: any;
    const replies = [
      new Response('', { status: 429, headers: { 'retry-after': '1' } }),
      new Response(JSON.stringify({ choices: [{ message: { content: '{"items":[]}' } }] }), {
        status: 200,
      }),
    ];
    const waits: number[] = [];
    const v = new OpenAiCompatVision(
      { baseUrl: 'https://x.test/v1', apiKey: 'sk-secret', model: 'gemini' },
      { sleep: async (ms) => void waits.push(ms) },
      (async (_u: string, init: any) => ((body = JSON.parse(init.body)), replies.shift()!)) as any,
    );
    expect(
      await v.extractPage({
        system: 'S',
        text: 'Page 1 of 1.',
        image: { data: Buffer.from('abc'), mime: 'image/jpeg' },
      }),
    ).toBe('{"items":[]}');
    expect(waits).toEqual([1000]);
    const user = body.messages[1].content;
    expect(user[0]).toEqual({ type: 'text', text: 'Page 1 of 1.' });
    expect(user[1].image_url.url).toBe(
      `data:image/jpeg;base64,${Buffer.from('abc').toString('base64')}`,
    );
  });

  it('reads AI_VISION_* first and falls back to AI_*', () => {
    const base = { AI_BASE_URL: 'https://t/v1', AI_API_KEY: 'k', AI_MODEL: 'text-model' };
    expect(visionFromEnv('openai-compat', base).label).toBe('openai-compat:text-model');
    expect(
      visionFromEnv('openai-compat', {
        ...base,
        AI_VISION_MODEL: 'vision-model',
        AI_VISION_BASE_URL: 'https://v/v1',
        AI_VISION_API_KEY: 'k2',
      }).label,
    ).toBe('openai-compat:vision-model');
    expect(() => visionFromEnv('openai-compat', {})).toThrow('AI_VISION_MODEL');
    expect(() => visionFromEnv('openai-compat', { AI_MODEL: 'm' })).toThrow('AI_VISION_BASE_URL');
    expect(visionFromEnv('anthropic', { AI_MODEL: 'claude-x', ANTHROPIC_API_KEY: 'k' }).label).toBe(
      'anthropic:claude-x',
    );
  });
});

// ───────── real PDFs and image folders ─────────
/** A tiny valid PDF (200×100 pt). `content` is the page's drawing operators; `extra` are additional objects (from object 5). */
function makePdf(content: string, extra: Buffer[] = [], resources = ''): Buffer {
  const objs: Buffer[] = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents 4 0 R /Resources << ${resources} >> >>`,
    ),
    Buffer.from(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`),
    ...extra,
  ];
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n')];
  const offsets: number[] = [];
  let pos = parts[0]!.length;
  objs.forEach((o, i) => {
    offsets.push(pos);
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from('\nendobj\n')]);
    parts.push(chunk);
    pos += chunk.length;
  });
  const xref =
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  parts.push(
    Buffer.from(
      `${xref}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`,
    ),
  );
  return Buffer.concat(parts);
}

describe('page sources', () => {
  it('renders a vector PDF at the requested DPI (page size × dpi/72)', async () => {
    const f = join(dir, 'vec.pdf');
    await writeFile(f, makePdf('0 0 0 rg 20 20 60 40 re f'));
    const src = await openPages(f);
    expect(src.count).toBe(1);
    const png = await src.render(1, 144);
    const m = await sharp(png).metadata();
    expect([m.width, m.height]).toEqual([400, 200]);
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    const px = (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
    expect(px(100, 120)).toBeLessThan(40); // inside the rectangle (PDF y is bottom-up)
    expect(px(300, 20)).toBeGreaterThan(215); // blank page area stays white, not transparent
    expect(src.inputSha).toMatch(/^[0-9a-f]{64}$/);
    await src.close();
  });

  it('renders a scan-style PDF (a page that is just an embedded image)', async () => {
    const jpeg = await sharp({
      create: { width: 100, height: 50, channels: 3, background: { r: 220, g: 0, b: 0 } },
    })
      .jpeg({ quality: 95 })
      .toBuffer();
    const image = Buffer.concat([
      Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width 100 /Height 50 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      ),
      jpeg,
      Buffer.from('\nendstream'),
    ]);
    const f = join(dir, 'scan.pdf');
    await writeFile(
      f,
      makePdf('q 200 0 0 100 0 0 cm /Im0 Do Q', [image], '/XObject << /Im0 5 0 R >>'),
    );
    const src = await openPages(f);
    const { data, info } = await sharp(await src.render(1, 72))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const i = (50 * info.width + 100) * info.channels;
    expect(data[i]).toBeGreaterThan(180);
    expect(data[i + 1]).toBeLessThan(60);
    await src.close();
  });

  it('reads a folder of page images in natural order and rejects other inputs', async () => {
    const d = join(dir, 'imgs');
    await mkdir(d, { recursive: true });
    for (const [name, w] of [
      ['page10.png', 30],
      ['page2.png', 20],
      ['page1.jpg', 10],
    ] as const) {
      await writeFile(
        join(d, name),
        await sharp({ create: { width: w, height: 10, channels: 3, background: '#888' } })
          .toFormat(name.endsWith('jpg') ? 'jpeg' : 'png')
          .toBuffer(),
      );
    }
    await writeFile(join(d, 'notes.txt'), 'x');
    const src = await openPages(d);
    expect(src.count).toBe(3);
    const widths = await Promise.all(
      [1, 2, 3].map(async (p) => (await sharp(await src.render(p, 250)).metadata()).width),
    );
    expect(widths).toEqual([10, 20, 30]);
    await expect(openPages(join(dir, 'nope'))).rejects.toThrow('Cannot read');
    await expect(openPages(join(d, 'notes.txt'))).rejects.toThrow('.pdf');
    await writeFile(join(dir, 'bad.pdf'), 'not a pdf');
    await expect(openPages(join(dir, 'bad.pdf'))).rejects.toThrow('not a readable PDF');
  });
});
