/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at loosely typed JSON records */
// Round trip: export's ZIP is fed to P1-S6's real reader and the dry run's asset index + validator.
// This file imports apps/web code, so tsconfig.json excludes it from the CLI's own type check (the web app has its
// own strict config and Prisma types); vitest still runs it. Nothing in apps/web imports the CLI.
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateImportDocument } from '@hsc/content-format';
import { createFsAssetStore } from '../../../apps/web/src/lib/imports/asset-store';
import { readPackage, rewriteFileRefs } from '../../../apps/web/src/lib/imports/package';
import { buildAssetIndex } from '../../../apps/web/src/lib/imports/plan';
import type { Batch } from './lib/batch';
import { sanitizeSvg } from './lib/svg';
import { writeZip } from './lib/zip';
import { buildExport } from './commands/export';

let dir: string;
beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'cc3rt-'))));
afterAll(async () => rm(dir, { recursive: true, force: true }));
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const folder = async (name: string) => {
  const d = join(dir, name);
  await mkdir(d, { recursive: true });
  return d;
};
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
const good = (key: string, over: Record<string, unknown> = {}) => {
  const rec = mcq(key, {
    triage: {
      status: 'NOT_RUN',
      humanCheckedBy: 'রহিম',
      humanCheckedAt: '2026-01-01T00:00:00.000Z',
    },
    ...over,
  });
  rec._cli = {
    solve: {
      promptVersion: 'solve-mcq/1',
      mcq: { answer: 1, confidence: 'HIGH', solution: '', numericResult: null, model: 'fake:m' },
    },
  };
  return rec;
};

describe('export package + round trip through the real P1-S6 reader', () => {
  it('writes records.json (cli + triage kept, _cli stripped), original + web files, and a manifest with both hashes; the server reads and validates it', async () => {
    const d = await folder('ok1');
    const transparent = await sharp({
      create: {
        width: 1200,
        height: 600,
        channels: 4,
        background: { r: 0, g: 0, b: 255, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    const small = await sharp({
      create: { width: 320, height: 240, channels: 3, background: '#a33' },
    })
      .jpeg()
      .toBuffer();
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>x()</script><foreignObject/><path d="M0 0L9 9" onclick="x()"/></svg>';
    await writeFile(join(d, 'circuit.png'), transparent);
    await writeFile(join(d, 'photo.jpg'), small);
    await writeFile(join(d, 'wave.svg'), svg);
    const withImages = good('mcq-img-0000001', {
      stem: 'চিত্র: ![সার্কিট](asset:file:circuit.png) এবং ![ঢেউ](asset:file:wave.svg)',
      assets: [{ ref: 'file:photo.jpg', file: 'photo.jpg', altBn: 'ছবি' }],
      stimulus: { stimulusKey: 'stim-0001', order: 1 },
    });
    const plain = good('mcq-plain-000001');
    const b = batch(withImages, plain);
    (b as any).stimuli = [
      { stimulusKey: 'stim-0001', body: 'অনুচ্ছেদ ![সার্কিট](asset:file:circuit.png)' },
    ];
    (b as any).cli = { samplingSeed: 42, modelLabels: ['fake:m'], promptVersion: 'solve-mcq/1' };
    withImages._cli.junk = 'solve drafts';

    const r = await buildExport(b, { assetDir: d });
    expect(r.counts).toMatchObject({ records: 2, mcq: 2, stimuli: 1, images: 3 });

    const zipPath = join(dir, 'ok1.zip');
    await writeFile(zipPath, r.zip);
    const store = createFsAssetStore(join(dir, 'store1'));
    const pkg = await readPackage(zipPath, store, '0190a000-0000-7000-8000-00000000000b'); // verifies every file against manifest.json (sha256 + bytes)
    const doc: any = JSON.parse(pkg.recordsJson.toString('utf8'));

    expect(JSON.stringify(doc)).not.toContain('_cli');
    expect(doc.cli).toMatchObject({ samplingSeed: 42, modelLabels: ['fake:m'] });
    expect(doc.records[0].triage.humanCheckedBy).toBe('রহিম');
    expect(doc.records[0].stem).toContain('asset:file:assets/web/circuit.webp');
    expect(doc.records[0].stem).toContain('asset:file:assets/web/wave.svg');
    expect(doc.records[0].assets[0]).toMatchObject({
      ref: 'file:assets/web/photo.webp',
      file: 'assets/original/photo.jpg',
      webFile: 'assets/web/photo.webp',
      altBn: 'ছবি',
    });
    expect(doc.stimuli[0].body).toContain('assets/web/circuit.webp');

    const paths = pkg.assets.map((a) => a.path).sort();
    expect(paths).toEqual([
      'assets/original/circuit.png',
      'assets/original/photo.jpg',
      'assets/original/wave.svg',
      'assets/web/circuit.webp',
      'assets/web/photo.webp',
      'assets/web/wave.svg',
    ]);
    const by = new Map(pkg.assets.map((a) => [a.path, a]));
    expect(by.get('assets/original/circuit.png')!.sha256).toBe(sha(transparent)); // original untouched
    expect(by.get('assets/web/circuit.webp')!.widthPx).toBe(800);
    expect(by.get('assets/web/photo.webp')!.widthPx).toBe(320); // never upscaled
    const manifest: any = r.manifest;
    expect(manifest).toMatchObject({
      cliVersion: expect.any(String),
      katexVersion: expect.any(String),
      samplingSeed: 42,
      modelLabels: ['fake:m'],
    });
    const web = manifest.files.find((f: any) => f.path === 'assets/web/circuit.webp');
    expect(web.derivedFrom).toBe('assets/original/circuit.png');
    expect(web.sha256).not.toBe(sha(transparent));

    // the sanitized SVG is what ships to students
    expect(manifest.files.find((f: any) => f.path === 'assets/web/wave.svg').sha256).toBe(
      sha(sanitizeSvg(svg)),
    );
    const shippedSvg = by.get('assets/web/wave.svg')!;
    expect(shippedSvg.mimeType).toBe('image/svg+xml');

    // dry run: same asset index + validator the server's runValidation uses (no database: nothing is in the media library yet)
    const rewritten = rewriteFileRefs(doc, pkg.assets);
    const index = await buildAssetIndex(
      { mediaAsset: { findMany: async () => [] } } as never,
      JSON.stringify(rewritten),
      pkg.assets,
    );
    const result = validateImportDocument(rewritten, {
      resolveAsset: index.resolve,
      rewriteText: index.rewriteText,
    });
    expect(result.fileMessages).toEqual([]);
    for (const rec of result.records)
      expect(rec.messages.filter((m) => m.level === 'ERROR')).toEqual([]);
    for (const s of result.stimuli)
      expect(s.messages.filter((m) => m.level === 'ERROR')).toEqual([]);
    expect(result.records.every((x) => x.prepared)).toBe(true);
  });

  it('a package with no images is still valid, and the same input gives byte-identical output', async () => {
    const d = await folder('ok2');
    const mk = () => batch(good('mcq-same-000001'), good('mcq-same-000002'));
    const a = await buildExport(mk(), { assetDir: d });
    const c = await buildExport(mk(), { assetDir: d });
    expect(a.zip.equals(c.zip)).toBe(true);
    const zipPath = join(dir, 'ok2.zip');
    await writeFile(zipPath, a.zip);
    const pkg = await readPackage(
      zipPath,
      createFsAssetStore(join(dir, 'store2')),
      '0190a000-0000-7000-8000-00000000000b',
    );
    expect(pkg.assets).toEqual([]);
    expect(JSON.parse(pkg.recordsJson.toString('utf8')).records).toHaveLength(2);
  });

  it('two different folders with the same file name do not overwrite each other', async () => {
    const d = await folder('ok3');
    await mkdir(join(d, 'a'), { recursive: true });
    await mkdir(join(d, 'b'), { recursive: true });
    const img = (c: string) =>
      sharp({ create: { width: 400, height: 300, channels: 3, background: c } })
        .png()
        .toBuffer();
    await writeFile(join(d, 'a', 'fig.png'), await img('#f00'));
    await writeFile(join(d, 'b', 'fig.png'), await img('#00f'));
    const r = await buildExport(
      batch(
        good('mcq-col-0000001', { stem: '![ক](asset:file:a/fig.png) ![খ](asset:file:b/fig.png)' }),
      ),
      { assetDir: d },
    );
    const files = (r.manifest as any).files.map((f: any) => f.path) as string[];
    expect(new Set(files).size).toBe(4);
  });

  it('zip writer output is readable and entry names are preserved', async () => {
    const zipPath = join(dir, 'w.zip');
    await writeFile(
      zipPath,
      writeZip([{ name: 'records.json', data: Buffer.from('{"records":[]}') }]),
    );
    const pkg = await readPackage(
      zipPath,
      createFsAssetStore(join(dir, 'store3')),
      '0190a000-0000-7000-8000-00000000000b',
    );
    expect(pkg.recordsJson.toString()).toBe('{"records":[]}');
  });
});
