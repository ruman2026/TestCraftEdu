/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at loosely typed JSON records */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Batch } from '../lib/batch';
import { makeWebDerivative } from '../lib/images';
import type { Solver } from '../lib/solver';
import { sanitizeSvg } from '../lib/svg';
import { explainBatch, guardSourceRef } from './explain';
import { buildExport, ExportRefused } from './export';

let dir: string;
beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'cc3-'))));
afterAll(async () => rm(dir, { recursive: true, force: true }));

// ───────── SVG sanitizer ─────────
describe('sanitizeSvg', () => {
  const wrap = (inner: string, attrs = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"${attrs}>${inner}</svg>`;

  it('removes <script> with its content', () => {
    const out = sanitizeSvg(wrap('<script>alert(1)</script><path d="M0 0L9 9"/>'));
    expect(out).not.toMatch(/script|alert/i);
    expect(out).toContain('<path d="M0 0L9 9"/>');
    expect(sanitizeSvg(wrap('<SCRIPT type="x">alert(1)</SCRIPT><g/>'))).not.toMatch(/alert/i);
  });

  it('removes every on* event handler, in any case', () => {
    const out = sanitizeSvg(
      wrap(
        '<rect width="5" height="5" onclick="x()" ONMOUSEOVER="y()" onload=z()/>',
        ' onload="boom()"',
      ),
    );
    expect(out).not.toMatch(/on[a-z]+=/i);
    expect(out).toContain('<rect width="5" height="5"/>');
  });

  it('removes external href / xlink:href and javascript: links, keeps same-document #refs', () => {
    const out = sanitizeSvg(
      wrap(
        '<defs><path id="a" d="M0 0"/></defs><use href="http://evil.test/x.svg#a"/><use xlink:href="https://evil.test/a"/><use xlink:href="javascript:alert(1)"/><use xlink:href="java&#x09;script:alert(2)"/><rect fill="url( http://evil.test/x )"/><use href="#a"/><use xlink:href="#a"/>' +
          '<a href="http://evil.test"><text>link</text></a><image href="http://evil.test/p.png"/>',
      ),
    );
    expect(out).not.toMatch(/evil|javascript|<a\b|<image/i);
    expect(out.match(/href="#a"/g)).toHaveLength(2);
  });

  it('removes <foreignObject> and everything inside it', () => {
    const out = sanitizeSvg(
      wrap(
        '<foreignObject width="9" height="9"><div xmlns="http://www.w3.org/1999/xhtml"><script>x()</script><b>hi</b></div></foreignObject><circle r="2"/>',
      ),
    );
    expect(out).not.toMatch(/foreignObject|<div|<b>|hi/i);
    expect(out).toContain('<circle r="2"/>');
  });

  it('drops DOCTYPE/entities, comments and processing instructions; blocks external CSS', () => {
    const out = sanitizeSvg(
      `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><!-- c -->` +
        wrap(
          '<style>@import url(http://evil.test/a.css); .a{fill:red}</style><rect style="fill:url(http://evil.test/p)" width="1" height="1"/><rect style="fill:url(#g)" width="1" height="1"/>',
        ),
    );
    expect(out).not.toMatch(/DOCTYPE|ENTITY|passwd|<!--|<\?xml|evil|@import/i);
    expect(out).toContain('fill:url(#g)');
  });

  it('keeps a clean diagram and minifies it; Bengali text survives', () => {
    const out = sanitizeSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">\n  <style>\n .t { fill: #333 }\n </style>\n  <g>\n    <text x="5" y="20" class="t">বল F = ma</text>\n  </g>\n</svg>\n`,
    );
    expect(out).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><style>.t { fill: #333 }</style><g><text x="5" y="20" class="t">বল F = ma</text></g></svg>',
    );
  });

  it('refuses input that is not an SVG or is malformed', () => {
    expect(() => sanitizeSvg('<html><body/></html>')).toThrow('no <svg>');
    expect(() => sanitizeSvg('<svg><g></svg>')).toThrow('malformed');
  });
});

// ───────── image derivative ─────────
describe('makeWebDerivative', () => {
  const png = (w: number, h: number, alpha: boolean) =>
    sharp({
      create: {
        width: w,
        height: h,
        channels: 4,
        background: alpha ? { r: 10, g: 20, b: 200, alpha: 0 } : { r: 10, g: 20, b: 200, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

  it('shrinks to 800 px wide keeping the aspect ratio, as WebP', async () => {
    const d = await makeWebDerivative(await png(1600, 1000, false));
    expect(d).toMatchObject({ width: 800, height: 500 });
    expect((await sharp(d.data).metadata()).format).toBe('webp');
  });

  it('never upscales', async () => {
    expect(await makeWebDerivative(await png(400, 300, false))).toMatchObject({
      width: 400,
      height: 300,
    });
  });

  it('keeps transparency: a transparent PNG stays transparent (not flattened onto white)', async () => {
    const d = await makeWebDerivative(await png(900, 600, true));
    expect(d.hasAlpha).toBe(true);
    const { data, info } = await sharp(d.data).raw().toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(4);
    expect(data[3]).toBe(0); // first pixel fully transparent
  });

  it('encodes JPEG without alpha and strips metadata', async () => {
    const jpg = await sharp({
      create: { width: 500, height: 400, channels: 3, background: '#336' },
    })
      .withExif({ IFD0: { Copyright: 'SECRET-OWNER' } })
      .jpeg()
      .toBuffer();
    expect((await sharp(jpg).metadata()).exif).toBeDefined();
    const d = await makeWebDerivative(jpg);
    expect(d.hasAlpha).toBe(false);
    expect((await sharp(d.data).metadata()).exif).toBeUndefined();
    expect(d.data.includes(Buffer.from('SECRET-OWNER'))).toBe(false);
  });
});

// ───────── explain ─────────
const mcq = (key: string, over: Record<string, unknown> = {}): any => ({
  importKey: key,
  type: 'MCQ',
  language: 'BN',
  stem: 'বলের একক কী?',
  options: [{ text: 'নিউটন' }, { text: 'জুল' }, { text: 'ওয়াট' }],
  answer: { correctOption: 1, keySource: 'BOOK_KEY' },
  ...over,
});
const batch = (...records: any[]): Batch =>
  ({ schemaVersion: '1.0', mode: 'CREATE_ONLY', records }) as Batch;
class FakeSolver implements Solver {
  prompts: Array<{ system: string; user: string }> = [];
  constructor(
    readonly label: string,
    private readonly reply: (user: string) => unknown,
  ) {}
  async complete(req: { system: string; user: string }): Promise<string> {
    this.prompts.push(req);
    const r = this.reply(req.user);
    if (r instanceof Error) throw r;
    return JSON.stringify(r);
  }
}

describe('F.10 sourceRef guard', () => {
  it('keeps a reference copied from the source text; strips anything else', () => {
    const src = 'পদার্থবিজ্ঞান ১ম পত্র, অধ্যায় ৩, পৃষ্ঠা ৪২: বলের একক নিউটন।';
    expect(guardSourceRef('অধ্যায় ৩, পৃষ্ঠা ৪২', { sourceText: src })).toEqual({
      sourceRef: 'অধ্যায় ৩, পৃষ্ঠা ৪২',
      stripped: null,
    });
    expect(guardSourceRef('পৃষ্ঠা ৯৯', { sourceText: src })).toEqual({
      sourceRef: null,
      stripped: 'পৃষ্ঠা ৯৯',
    });
    expect(guardSourceRef('page 12', { sourceText: null })).toEqual({
      sourceRef: null,
      stripped: 'page 12',
    });
    expect(
      guardSourceRef('Chapter 3, p. 42', { sourceText: 'chapter 3,  P. 42 says…' }).sourceRef,
    ).toBe('Chapter 3, p. 42');
    expect(guardSourceRef('অধ্যায় ৫', { sourceText: '', existingRef: 'অধ্যায় ৫' }).sourceRef).toBe(
      'অধ্যায় ৫',
    );
    expect(guardSourceRef('  ', { sourceText: 'x' })).toEqual({ sourceRef: null, stripped: null });
  });
});

describe('explain', () => {
  const reply = (over: Record<string, unknown> = {}) => ({
    concept: 'ধারণা',
    reasoning: 'যুক্তি',
    misconception: null,
    optionNotes: ['ঠিক', 'ভুল', 'ভুল'],
    sourceRef: null,
    ...over,
  });

  it('drafts only records lacking a human explanation and a confirmed key; marks them AI_DRAFTED', async () => {
    const human = mcq('mcq-human-0001', {
      explanation: { tier: 1, origin: 'HUMAN', concept: 'আমার লেখা' },
    });
    const noKey = mcq('mcq-nokey-0001', { answer: { correctOption: 1, keySource: 'NONE' } });
    const need = mcq('mcq-need-00001');
    const b = batch(human, noKey, need);
    const fake = new FakeSolver('fake:m', () => reply());
    const r = await explainBatch(b, fake, { styleGuide: { text: 'সংক্ষিপ্ত লিখুন', version: 'sg1' } });
    expect(r).toMatchObject({ drafted: 1, skippedHuman: 1, skippedNoKey: 1, failed: 0 });
    expect(fake.prompts).toHaveLength(1);
    expect(fake.prompts[0]!.system).toContain('সংক্ষিপ্ত লিখুন');
    expect(fake.prompts[0]!.user).toContain('Correct option (confirmed): 1');
    expect(human.explanation.concept).toBe('আমার লেখা');
    expect(need.explanation).toMatchObject({
      tier: 2,
      origin: 'AI_DRAFTED',
      generator: 'fake:m',
      styleGuideVersion: 'sg1',
      optionNotes: ['ঠিক', 'ভুল', 'ভুল'],
    });
    expect(need._cli.explain.promptVersion).toBe('explain-mcq/1');
    expect((b.cli as any).promptVersion).toContain('explain-mcq/1');
    expect((b.cli as any).modelLabels).toContain('fake:m');
    // idempotent: a second run does not re-ask
    await explainBatch(b, fake);
    expect(fake.prompts).toHaveLength(1);
  });

  it('strips an invented sourceRef and keeps one copied from the supplied source text', async () => {
    const a = mcq('mcq-ref-000001');
    const c = mcq('mcq-ref-000002');
    const n = mcq('mcq-ref-000003');
    const b = batch(a, c, n);
    const fake = new FakeSolver('f', (u) =>
      reply({ sourceRef: u.includes('SRC-A') ? 'পৃষ্ঠা ৪২' : 'পৃষ্ঠা ৭৭' }),
    );
    const r = await explainBatch(b, fake, {
      sources: {
        'mcq-ref-000001': 'SRC-A … পৃষ্ঠা ৪২ …',
        'mcq-ref-000002': 'অন্য উৎস, কোনো পৃষ্ঠা নম্বর নেই',
      },
    });
    expect(a.explanation.sourceRef).toBe('পৃষ্ঠা ৪২');
    expect(c.explanation.sourceRef).toBeNull();
    expect(c._cli.explain.strippedSourceRef).toBe('পৃষ্ঠা ৭৭');
    expect(n.explanation.sourceRef).toBeNull(); // no source text supplied at all
    expect(r.strippedRefs).toBe(2);
    expect(fake.prompts[2]!.user).toContain('sourceRef must be null');
  });

  it('Tier 1 omits option notes; notes are padded/trimmed to the option count; failures are recorded and retried', async () => {
    const one = mcq('mcq-t1-0000001');
    const short = mcq('mcq-t2-0000001');
    const bad = mcq('mcq-bad-0000001', { stem: 'BAD' });
    const b = batch(one, short, bad);
    let fail = true;
    const fake = new FakeSolver('f', (u) =>
      u.includes('BAD') && fail ? new Error('HTTP 500') : reply({ optionNotes: ['শুধু একটি'] }),
    );
    await explainBatch(batch(one), fake, { tier: 1 });
    expect(one.explanation.optionNotes).toBeUndefined();
    expect(one.explanation.tier).toBe(1);
    const r = await explainBatch(b, fake);
    expect(short.explanation.optionNotes).toEqual(['শুধু একটি', null, null]);
    expect(r.failed).toBe(1);
    fail = false;
    expect((await explainBatch(b, fake)).drafted).toBe(1);
  });
});

// ───────── export ─────────
async function folder(name: string) {
  const d = join(dir, name);
  await mkdir(d, { recursive: true });
  return d;
}
const solved = (rec: any, answer = 1, confidence = 'HIGH') => (
  (rec._cli = {
    ...(rec._cli ?? {}),
    solve: {
      promptVersion: 'solve-mcq/1',
      mcq: { answer, confidence, solution: '', numericResult: null, model: 'fake:m' },
    },
  }),
  rec
);
const good = (key: string, over: Record<string, unknown> = {}) =>
  solved(
    mcq(key, {
      triage: {
        status: 'NOT_RUN',
        humanCheckedBy: 'রহিম',
        humanCheckedAt: '2026-01-01T00:00:00.000Z',
      },
      ...over,
    }),
  );
const refused = async (b: Batch, d: string) => {
  try {
    await buildExport(b, { assetDir: d });
  } catch (e) {
    if (e instanceof ExportRefused) return e.problems.map((p) => p.code);
    throw e;
  }
  return [];
};

describe('export refusals', () => {
  it('refuses a Red record, listing why', async () => {
    const d = await folder('r1');
    const rec = good('mcq-red-000001');
    rec._cli.solve.mcq.answer = 2; // AI ≠ key → KEY_MISMATCH
    rec.triage.humanCheckedBy = null;
    expect(await refused(batch(rec), d)).toContain('TRIAGE_RED');
  });

  it('refuses a keyless record nobody confirmed; accepts it once keySource is TEAM with humanCheckedBy', async () => {
    const d = await folder('r2');
    const none = solved(
      mcq('mcq-none-00001', { answer: { correctOption: 1, keySource: 'NONE' } }),
      2,
    );
    expect(await refused(batch(none), d)).toContain('UNCONFIRMED_AI_KEY');
    const team = good('mcq-none-00002', { answer: { correctOption: 2, keySource: 'TEAM' } });
    team._cli.solve.mcq.answer = 2;
    expect(await refused(batch(team), d)).toEqual([]);
  });

  it('lets a named reviewer waive UNBALANCED_EQUATION only; every other Red stays blocked', async () => {
    const d = await folder('r-waive');
    const lone = '$\\ce{C=O}$ মূলক আছে। নিচের কোনটি সঠিক?';
    // human-confirmed equation false positive → exports
    const ok = good('mcq-waive-00001', { stem: lone });
    expect(await refused(batch(ok), d)).toEqual([]);
    // same record, nobody confirmed → still Red
    const unreviewed = good('mcq-waive-00002', { stem: lone });
    unreviewed.triage.humanCheckedBy = null;
    expect(await refused(batch(unreviewed), d)).toContain('TRIAGE_RED');
    // a blank reviewer name does not count
    const blank = good('mcq-waive-00003', { stem: lone });
    blank.triage.humanCheckedBy = '   ';
    expect(await refused(batch(blank), d)).toContain('TRIAGE_RED');
    // confirmed equation noise must not hide a different Red reason (AI disagrees with the key)
    const mixed = good('mcq-waive-00004', { stem: lone });
    mixed._cli.solve.mcq.answer = 2;
    expect(await refused(batch(mixed), d)).toContain('TRIAGE_RED');
    // a non-equation Red with a named reviewer stays blocked
    const katex = good('mcq-waive-00005', { stem: '$\\frac{1$' });
    expect(await refused(batch(katex), d)).toContain('KATEX_PARSE');
  });

  it('refuses schema/validation errors and an unread AI Tier 2 explanation', async () => {
    const d = await folder('r3');
    const broken = good('mcq-broken-0001', { stem: '$\\frac{1$' });
    expect(await refused(batch(broken), d)).toEqual(expect.arrayContaining(['KATEX_PARSE']));
    const ai = good('mcq-ai-0000001', {
      explanation: { tier: 2, origin: 'AI_DRAFTED', concept: 'x', optionNotes: ['a', 'b', 'c'] },
    });
    ai.triage.humanCheckedBy = null;
    expect(await refused(batch(ai), d)).toContain('AI_EXPLANATION_UNREVIEWED');
  });

  it('diagram checks: ALT_MISSING, IMAGE_TOO_NARROW, ASSET_TOO_LARGE, unsafe path; reports everything at once', async () => {
    const d = await folder('r4');
    await writeFile(
      join(d, 'ok.png'),
      await sharp({ create: { width: 400, height: 300, channels: 3, background: '#fff' } })
        .png()
        .toBuffer(),
    );
    await writeFile(
      join(d, 'narrow.png'),
      await sharp({ create: { width: 200, height: 200, channels: 3, background: '#fff' } })
        .png()
        .toBuffer(),
    );
    await writeFile(join(d, 'huge.png'), Buffer.alloc(2 * 1024 * 1024 + 1));
    const noAlt = good('mcq-alt-000001', { stem: 'দেখো ![](asset:file:ok.png)' });
    const english = good('mcq-alt-000002', { stem: 'দেখো ![diagram](asset:file:ok.png)' });
    const narrow = good('mcq-narrow-0001', { stem: 'দেখো ![ছবি](asset:file:narrow.png)' });
    const huge = good('mcq-huge-000001', { stem: 'দেখো ![ছবি](asset:file:huge.png)' });
    const evil = good('mcq-evil-000001', { stem: 'দেখো ![ছবি](asset:file:../secret.png)' });
    const codes = await refused(batch(noAlt, english, narrow, huge, evil), d);
    expect(codes.filter((c) => c === 'ALT_MISSING')).toHaveLength(2);
    expect(codes).toEqual(
      expect.arrayContaining(['IMAGE_TOO_NARROW', 'ASSET_TOO_LARGE', 'ASSET_PATH_UNSAFE']),
    );
  });

  it('an assets[] entry with no Bengali altBn is ALT_MISSING; with it, fine', async () => {
    const d = await folder('r5');
    await writeFile(
      join(d, 'fig.png'),
      await sharp({ create: { width: 400, height: 300, channels: 3, background: '#fff' } })
        .png()
        .toBuffer(),
    );
    const bad = good('mcq-ass-000001', {
      assets: [{ ref: 'file:fig.png', file: 'fig.png', altEn: 'figure' }],
    });
    expect(await refused(batch(bad), d)).toContain('ALT_MISSING');
    const ok = good('mcq-ass-000002', {
      assets: [{ ref: 'file:fig.png', file: 'fig.png', altBn: 'ছবি' }],
    });
    expect(await refused(batch(ok), d)).toEqual([]);
  });

  it('never modifies the batch it is given', async () => {
    const d = await folder('r6');
    const b = batch(good('mcq-keep-000001'));
    const before = JSON.stringify(b);
    await buildExport(b, { assetDir: d });
    expect(JSON.stringify(b)).toBe(before);
  });
});
