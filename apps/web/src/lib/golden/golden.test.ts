import { createHash } from 'node:crypto';
import { renderRich, type AssetRef } from '@hsc/content-format';
import { describe, expect, it } from 'vitest';
import { hasAlpha, N3_ITEMS, textsOf, uncovered } from './coverage';
import { hasRealGolden, loadGolden } from './load';

// The Golden Dataset guards (PRD N.3). Runs on the real set when fixtures/golden/real exists, else the sample.
const sample = loadGolden('sample');
const set = loadGolden();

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

describe(`N.3 coverage of the ${set.kind} set`, () => {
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

  it('the real set, once present, has the 50 questions and is verified', () => {
    if (!hasRealGolden() || set.kind !== 'real') return; // sample run: gate stays open, reported in the PR
    expect(set.doc.records).toHaveLength(50);
    expect(set.verified).toBe(true);
    expect(set.isSample).toBe(false);
  });
});

describe('every field of the set renders with no issue (B.1 criterion 6)', () => {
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
    const neg = sample.negative['broken-formula.json'] as { records: Array<{ stem: string }> };
    const res = renderRich(neg.records[0]?.stem ?? '');
    expect(res.issues.map((i) => i.code)).toContain('KATEX_ERROR');
    expect(res.issues[0]?.snippet).toContain('\\frac');
  });
});
