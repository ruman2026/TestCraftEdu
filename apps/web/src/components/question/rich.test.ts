import { describe, expect, it } from 'vitest';
import { renderRich } from '@hsc/content-format';
import { decorateRich, LONG_INLINE_TEX } from './rich';

const labels = { scrollMath: 'গণিত স্ক্রল', scrollTable: 'টেবিল স্ক্রল' };
const deco = (src: string) => decorateRich(renderRich(src).html, labels);

describe('decorateRich: long inline math', () => {
  const long = `$${'a + '.repeat(LONG_INLINE_TEX)}b$`;

  it('makes a paragraph with a long inline formula a focusable scroll region', () => {
    const html = deco(`সমাধান: ${long} পাওয়া যায়।`);
    expect(html).toContain('<p class="math-scroll" role="region" tabindex="0"');
    expect(html).toContain(`aria-label="${labels.scrollMath}"`);
  });

  it('leaves short inline math and plain text alone', () => {
    const html = deco('মান $x = 2$ হলে কত?');
    expect(html).not.toContain('math-scroll');
    expect(html).not.toContain('tabindex');
  });

  it('leaves display math to its own scroll region (no second one on the paragraph)', () => {
    const html = deco(`$$${'a + '.repeat(LONG_INLINE_TEX)}b$$`);
    expect(html).not.toContain('math-scroll');
    expect(html).toContain('<span class="katex-display" role="region" tabindex="0"');
  });

  it('wraps the content of a list item instead of giving <li> a role', () => {
    const html = deco(`- ${long}\n- সংক্ষিপ্ত`);
    expect(html).toContain('<li><div class="math-scroll" role="region" tabindex="0"');
    expect(html).not.toContain('<li class');
  });
});
