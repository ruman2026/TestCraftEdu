import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { detectBijoy, renderRich, type AssetRef } from '@hsc/content-format';
import { describe, expect, it } from 'vitest';
import { hasAlpha, N3_ITEMS, textsOf, uncovered } from './coverage';
import { GOLDEN_ROOT, hasRealGolden, loadGolden, type GoldenSet } from './load';

// The Golden Dataset guards (PRD N.3). The structural sample and the real 50 are both checked on every run.
const sample = loadGolden('sample');
const real = hasRealGolden() ? loadGolden('real') : null;
const sets: GoldenSet[] = real ? [sample, real] : [sample];

describe('sample fixture is clearly a sample (CLAUDE.md: never treat sample data as verified)', () => {
  it('declares itself unverified and marks every record isSample', () => {
    expect(sample.isSample).toBe(true);
    expect(sample.verified).toBe(false);
    for (const r of sample.doc.records) expect(r.isSample, r.importKey).toBe(true);
  });

  it('never asks to publish, so a sample import can only produce drafts', () => {
    for (const r of sample.doc.records) expect(r['publish'], r.importKey).toBeUndefined();
    for (const r of sample.doc.records) expect(r.importKey).toMatch(/^golden-sample-/);
  });

  it('carries only placeholder text', () => {
    for (const r of sample.doc.records)
      expect(textsOf(r)[0], r.importKey).toMatch(/^\[(নমুনা|Sample)/);
  });

  it('lists every file in manifest.json with the right sha256 and size, and no extras', () => {
    const listed = new Map(sample.manifest.files.map((f) => [f.path, f]));
    expect([...listed.keys()].sort()).toEqual(Object.keys(sample.assets).sort());
    for (const [p, buf] of Object.entries(sample.assets)) {
      expect(createHash('sha256').update(buf).digest('hex'), p).toBe(listed.get(p)?.sha256);
      expect(buf.length, p).toBe(listed.get(p)?.bytes);
    }
  });

  it('keeps the original image and a transparent derivative', () => {
    expect(hasAlpha('a.png', sample.assets['assets/original/diagram-alpha.png'] as Buffer)).toBe(
      true,
    );
    expect(hasAlpha('a.webp', sample.assets['assets/web/diagram-alpha.webp'] as Buffer)).toBe(true);
    expect(hasAlpha('a.webp', sample.assets['assets/web/stim-figure.webp'] as Buffer)).toBe(false);
  });
});

describe.each(sets.map((x) => [x.kind, x] as const))('N.3 coverage of the %s set', (_kind, set) => {
  it.each(N3_ITEMS.map((i) => [i.id, i] as const))('covers %s', (_id, item) => {
    expect(item.find(set).length, item.need).toBeGreaterThanOrEqual(item.min);
  });

  it('has no uncovered N.3 item', () => {
    expect(uncovered(set)).toEqual([]);
  });

  it('keeps import keys unique', () => {
    const k = set.doc.records.map((r) => r.importKey);
    expect(new Set(k).size).toBe(k.length);
  });

  it('uses no short-syllabus variant anywhere (Full-Syllabus-Only)', () => {
    expect(JSON.stringify(set.doc)).not.toMatch(/syllabusVariant|SHORT_2022/);
  });
});

describe.skipIf(!real)('the real Golden Dataset (fixtures/golden/real)', () => {
  const r = real as GoldenSet;
  const dir = path.join(GOLDEN_ROOT, 'real');

  it('has exactly 50 questions: no sample flag, no placeholder text', () => {
    expect(r.isSample).toBe(false);
    expect(r.doc.records).toHaveLength(50);
    for (const rec of r.doc.records) {
      expect(rec.isSample, rec.importKey).toBe(false);
      expect(rec.importKey, rec.importKey).not.toMatch(/^golden-sample-/);
      expect(textsOf(rec).join(' '), rec.importKey).not.toMatch(/\[(নমুনা|Sample)/);
    }
  });

  it('never asks to publish, so an import can only produce drafts', () => {
    for (const rec of r.doc.records) expect(rec['publish'], rec.importKey).toBeUndefined();
  });

  it('is not signed off until the founder flips verified (the gate stays visible)', () => {
    const meta = JSON.parse(readFileSync(path.join(dir, 'dataset.json'), 'utf8')) as {
      verified: unknown;
    };
    expect(typeof meta.verified).toBe('boolean');
    expect(r.verified).toBe(meta.verified);
  });

  it('lists every file in manifest.json with the right sha256 and size, and no extras', () => {
    const listed = new Map(r.manifest.files.map((f) => [f.path, f]));
    expect([...listed.keys()].sort()).toEqual(Object.keys(r.assets).sort());
    for (const [p, buf] of Object.entries(r.assets)) {
      expect(createHash('sha256').update(buf).digest('hex'), p).toBe(listed.get(p)?.sha256);
      expect(buf.length, p).toBe(listed.get(p)?.bytes);
    }
  });

  it('records.json matches the sha256 the CLI export wrote into the manifest', () => {
    const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as {
      recordsSha256: string;
    };
    const bytes = readFileSync(path.join(dir, 'records.json'));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(manifest.recordsSha256);
  });

  it('keeps the original PNG and an alpha-preserving WebP derivative', () => {
    const webps = Object.entries(r.assets).filter(
      ([f]) => f.startsWith('assets/web/') && f.endsWith('.webp'),
    );
    expect(webps.length).toBeGreaterThan(0);
    const withAlpha = webps.filter(([f, b]) => hasAlpha(f, b));
    expect(withAlpha.length).toBeGreaterThan(0);
    for (const [f] of withAlpha) {
      const orig =
        r.assets[f.replace('assets/web/', 'assets/original/').replace(/\.webp$/, '.png')];
      expect(orig && hasAlpha('a.png', orig), f).toBe(true);
    }
  });

  it('rejects its own Bijoy sample and its broken formula', () => {
    const bijoy = r.negative['bijoy-rejected.json'] as { records: Array<{ stem: string }> };
    expect(detectBijoy(bijoy.records[0]?.stem ?? '')).toBe('DETECTED');
    const broken = r.negative['broken-formula.json'] as { records: Array<{ stem: string }> };
    const res = renderRich(broken.records[0]?.stem ?? '');
    expect(res.issues.map((i) => i.code)).toContain('KATEX_ERROR');
  });
});

describe.each(sets.map((x) => [x.kind, x] as const))(
  'every field of the %s set renders with no issue (B.1 criterion 6)',
  (_kind, set) => {
    const byFile = new Map(set.manifest.files.map((f) => [f.path, f]));
    const resolveAsset = (ref: string): AssetRef | null => {
      // refs in records.json are `file:<path>` / `sha256:<hex>` before import; here any listed file resolves.
      const p = ref.replace(/^file:/, '');
      const f = byFile.get(p) ?? [...byFile.values()].find((x) => ref === `sha256:${x.sha256}`);
      return f ? { id: f.sha256, sha256: f.sha256, url: `/media/${f.path}`, altText: 'alt' } : null;
    };
    const render = (src: string, mcqFormat?: 'STANDARD' | 'MULTIPLE_COMPLETION') =>
      renderRich(src.replaceAll('asset:file:', 'asset:'), { mcqFormat, resolveAsset });

    it('renders every record field and stimulus without KaTeX or asset issues', () => {
      const bad: string[] = [];
      for (const r of set.doc.records)
        for (const t of textsOf(r)) {
          const res = render(t, r.mcqFormat);
          if (res.issues.length) bad.push(`${r.importKey}: ${JSON.stringify(res.issues)}`);
        }
      for (const s of set.doc.stimuli ?? []) {
        const res = render(s.body);
        if (res.issues.length) bad.push(`${s.stimulusKey}: ${JSON.stringify(res.issues)}`);
      }
      expect(bad).toEqual([]);
    });

    it('rejects the deliberately broken formula, naming the formula', () => {
      const neg = set.negative['broken-formula.json'] as { records: Array<{ stem: string }> };
      const res = renderRich(neg.records[0]?.stem ?? '');
      expect(res.issues.map((i) => i.code)).toContain('KATEX_ERROR');
      expect(res.issues[0]?.snippet).toContain('\\frac');
    });
  },
);
