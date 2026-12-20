import { describe, expect, it } from 'vitest';
import { KATEX_VERSION, renderRich, type AssetRef } from './render';

const ASSET: AssetRef = {
  id: 'a1',
  sha256: 'f'.repeat(64),
  url: 'https://img.example/a1.webp',
  widthPx: 400,
  heightPx: 300,
};
const resolve = (ref: string) => (ref === 'a1' ? ASSET : null);

describe('renderRich', () => {
  it('pins KaTeX to the exact version in package.json (app and CLI stay identical)', () => {
    expect(KATEX_VERSION).toBe('0.19.1');
  });

  it('keeps KaTeX layout styles, classes and MathML intact (PRD K.9)', () => {
    const { html, issues } = renderRich('বেগ $\\frac{a}{b}$ এবং $$x^2$$', {});
    expect(issues).toEqual([]);
    expect(html).toContain('class="katex"');
    expect(html).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML"');
    expect(html).toContain('class="katex-mathml"');
    expect(html).toMatch(/style="height:[\d.]+em;?"/);
    expect(html).toContain('class="katex-display"');
    expect(html).toContain('<annotation encoding="application/x-tex">\\frac{a}{b}</annotation>');
  });

  it('renders mhchem both inside math and as bare \\ce{}', () => {
    const { html, issues } = renderRich('$\\ce{N2 + 3H2 <=> 2NH3}$ এবং \\ce{H2O}', {});
    expect(issues).toEqual([]);
    expect(html.match(/class="katex"/g)).toHaveLength(2);
  });

  it('reports a broken formula with the formula text', () => {
    const { issues } = renderRich('ভুল $\\frac{a$ সূত্র', {});
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: 'KATEX_ERROR', snippet: '\\frac{a' });
  });

  it('does not allow \\href or \\url (trust is off) and records the error', () => {
    const { html, issues } = renderRich('$\\href{javascript:alert(1)}{x}$', {});
    expect(issues[0]?.code).toBe('KATEX_ERROR');
    expect(html).not.toContain('href=');
  });

  it('never lets raw HTML through', () => {
    const { html } = renderRich(
      '<script>alert(1)</script> <img src=x onerror=alert(1)> **ঠিক**',
      {},
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<strong>ঠিক</strong>');
  });

  it('cannot be tricked with the internal placeholder characters', () => {
    const { html } = renderRich('a \uE0000\uE001 b', {});
    expect(html).not.toContain('\uE000');
  });

  it('renders the constrained Markdown subset: lists, pipe tables, line breaks', () => {
    const { html } = renderRich(
      '- এক\n- দুই\n\n1. ক\n2. খ\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nলাইন১\nলাইন২',
      {},
    );
    expect(html).toContain('<ul>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<table>');
    expect(html).toMatch(/<br ?\/?>/);
  });

  it('resolves asset images and reports missing or non-asset images', () => {
    const ok = renderRich('![চিত্র](asset:a1)', { resolveAsset: resolve });
    expect(ok.html).toContain('<img src="https://img.example/a1.webp" alt="চিত্র"');
    expect(ok.assets.map((a) => a.id)).toEqual(['a1']);
    expect(renderRich('![x](asset:zzz)', { resolveAsset: resolve }).issues[0]?.code).toBe(
      'ASSET_MISSING',
    );
    expect(
      renderRich('![x](https://evil.example/x.png)', { resolveAsset: resolve }).issues[0]?.code,
    ).toBe('IMAGE_NOT_ASSET');
  });

  it('does not treat a lone $ as math', () => {
    const { html, issues } = renderRich('দাম $ 5 এবং আরেকটি \\$ চিহ্ন', {});
    expect(issues).toEqual([]);
    expect(html).not.toContain('class="katex"');
  });
});

describe('MULTIPLE_COMPLETION (বহুপদী, PRD N.4.1 fix #4)', () => {
  const stem =
    'সরল ছন্দিত স্পন্দনের ক্ষেত্রে—\ni. ত্বরণ সরণের সমানুপাতিক\nii. সাম্যাবস্থানে বেগ $v_{max}$\niii. প্রান্তীয় অবস্থানে গতিশক্তি সর্বোচ্চ\nনিচের কোনটি সঠিক?';

  it('renders i/ii/iii as one ordered list between the lead-in and the question line', () => {
    const { html, issues } = renderRich(stem, { mcqFormat: 'MULTIPLE_COMPLETION' });
    expect(issues).toEqual([]);
    expect(html).toMatch(
      /^<p>সরল ছন্দিত স্পন্দনের ক্ষেত্রে—<\/p>\s*<ol class="stmts" type="i">(<li>.*?<\/li>){3}<\/ol>\s*<p>নিচের কোনটি সঠিক\?<\/p>$/s,
    );
    expect(html).toContain('class="katex"');
  });

  it('a STANDARD question with the same lines stays plain paragraphs', () => {
    const { html } = renderRich(stem, { mcqFormat: 'STANDARD' });
    expect(html).not.toContain('class="stmts"');
  });

  it('a single numbered line is not a list, and a run not starting at i keeps its start', () => {
    expect(renderRich('i. একা\nকোনটি?', { mcqFormat: 'MULTIPLE_COMPLETION' }).html).not.toContain(
      '<ol',
    );
    expect(renderRich('ii. এক\niii. দুই', { mcqFormat: 'MULTIPLE_COMPLETION' }).html).toContain(
      'start="2"',
    );
  });
});
