import { CliError } from './batch';

/**
 * Allow-list SVG sanitizer + minifier (PRD F.7). Anything not on a list is removed: unknown elements are dropped
 * together with their children (`script`, `foreignObject`, `a`, `image`, `animate`, `set`, `iframe`, …), unknown
 * attributes are dropped (every `on*` handler), and `href` / `xlink:href` survive only as same-document `#id`
 * references. DOCTYPE/entities, comments, processing instructions and CDATA are removed. A `<style>` block is kept
 * only when it has no `@import`, no `url()` other than `url(#id)`, and no script-ish constructs.
 */
const ELEMENTS = [
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'textPath',
  'title',
  'desc',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'marker',
  'pattern',
  'style',
];
const ATTRIBUTES = [
  'id',
  'class',
  'style',
  'x',
  'y',
  'width',
  'height',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x1',
  'y1',
  'x2',
  'y2',
  'fx',
  'fy',
  'd',
  'points',
  'transform',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'letter-spacing',
  'text-anchor',
  'text-decoration',
  'dominant-baseline',
  'alignment-baseline',
  'baseline-shift',
  'viewBox',
  'preserveAspectRatio',
  'version',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'spreadMethod',
  'patternUnits',
  'patternContentUnits',
  'patternTransform',
  'markerWidth',
  'markerHeight',
  'markerUnits',
  'refX',
  'refY',
  'orient',
  'clip-path',
  'clip-rule',
  'clipPathUnits',
  'mask',
  'maskUnits',
  'maskContentUnits',
  'marker-start',
  'marker-mid',
  'marker-end',
  'dx',
  'dy',
  'rotate',
  'textLength',
  'lengthAdjust',
  'startOffset',
  'xml:space',
  'display',
  'visibility',
  'vector-effect',
  'href',
  'xlink:href',
  'xmlns',
  'xmlns:xlink',
];
const ELEMENT_CASE = new Map(ELEMENTS.map((e) => [e.toLowerCase(), e]));
const ATTR_CASE = new Map(ATTRIBUTES.map((a) => [a.toLowerCase(), a]));
const NAMESPACES = new Set(['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink']);
const TEXT_ELEMENTS = new Set(['text', 'tspan', 'textPath', 'title', 'desc', 'style']);

const TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<(\/?)([A-Za-z][\w:.-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"'/]+))?)*)\s*(\/?)>|[^<]+|</g;
const ATTR = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"'/]+)))?/g;

const decode = (v: string) =>
  v
    .replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);?/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&(?:colon|Tab|NewLine);/gi, '');
const esc = (v: string) =>
  v
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');

function safeValue(name: string, raw: string): string | null {
  // Drop control characters and spaces before inspecting: `java\tscript:` must not slip past the checks.
  // eslint-disable-next-line no-control-regex -- matching control characters is the point
  const v = decode(raw).replace(/[\u0000-\u0020\u007f-\u009f]+/g, '');
  if (name === 'href' || name === 'xlink:href') return /^#[\w.:-]+$/.test(v) ? v : null;
  if (name === 'xmlns' || name === 'xmlns:xlink') return NAMESPACES.has(v) ? v : null;
  if (/javascript:|vbscript:|data:|expression\s*\(|@import|behavior\s*:|-moz-binding/i.test(v))
    return null;
  // url() may only point inside the document
  for (const m of v.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi))
    if (!/^#[\w.:-]+$/.test(m[2] ?? '')) return null;
  return raw;
}

function safeStyle(css: string): boolean {
  const t = decode(css);
  if (/@import|javascript:|vbscript:|expression\s*\(|behavior\s*:|-moz-binding|<\/?script/i.test(t))
    return false;
  for (const m of t.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi))
    if (!/^#[\w.:-]+$/.test(m[2] ?? '')) return false;
  return true;
}

export function sanitizeSvg(source: string): string {
  const out: string[] = [];
  const stack: string[] = [];
  let skip = 0; // depth inside a dropped element
  let sawRoot = false;
  let styleBuf: { idx: number; text: string } | null = null;

  for (const m of source.replace(/^\uFEFF/, '').matchAll(TOKEN)) {
    const whole = m[0];
    const rawName = m[2];
    if (rawName === undefined) {
      // text, comment, CDATA, doctype, PI, stray "<"
      if (
        whole.startsWith('<![CDATA[') &&
        !skip &&
        stack.length &&
        TEXT_ELEMENTS.has(stack[stack.length - 1]!)
      ) {
        const t = whole.slice(9, -3);
        if (styleBuf) styleBuf.text += t;
        else out.push(esc(t.replace(/&/g, '&amp;').replace(/</g, '&lt;')));
      } else if (!whole.startsWith('<') && !skip && stack.length) {
        const top = stack[stack.length - 1]!;
        if (TEXT_ELEMENTS.has(top)) {
          if (styleBuf) styleBuf.text += whole;
          else out.push(whole.replace(/\s+/g, ' '));
        }
      }
      continue;
    }
    const closing = m[1] === '/';
    const selfClosing = m[4] === '/';
    const canon = ELEMENT_CASE.get(rawName.toLowerCase());

    if (closing) {
      if (skip) {
        skip--;
        continue;
      }
      const top = stack.pop();
      if (!top) throw new CliError('SVG is malformed (unbalanced tags)');
      if (top === 'style' && styleBuf) {
        if (safeStyle(styleBuf.text))
          out[styleBuf.idx] = `<style>${esc(styleBuf.text).replace(/\s+/g, ' ').trim()}</style>`;
        else out[styleBuf.idx] = '';
        styleBuf = null;
        continue;
      }
      out.push(`</${top}>`);
      continue;
    }
    if (skip) {
      if (!selfClosing) skip++;
      continue;
    }
    if (
      !canon ||
      (stack.length === 0 && canon !== 'svg') ||
      (canon === 'svg' && sawRoot && stack.length === 0)
    ) {
      if (!selfClosing) skip++;
      continue;
    }
    if (canon === 'svg' && stack.length === 0) sawRoot = true;
    const attrs: string[] = [];
    for (const a of (m[3] ?? '').matchAll(ATTR)) {
      const an = ATTR_CASE.get(a[1]!.toLowerCase());
      if (!an) continue; // includes every on* handler
      const raw = a[2] ?? a[3] ?? a[4] ?? '';
      const val = safeValue(an, raw);
      if (val !== null) attrs.push(`${an}="${esc(val)}"`);
    }
    if (canon === 'style') {
      if (selfClosing) continue;
      stack.push('style');
      styleBuf = { idx: out.length, text: '' };
      out.push('');
      continue;
    }
    out.push(`<${canon}${attrs.length ? ' ' + attrs.join(' ') : ''}${selfClosing ? '/>' : '>'}`);
    if (!selfClosing) stack.push(canon);
  }
  if (!sawRoot) throw new CliError('SVG has no <svg> root element');
  if (stack.length || skip) throw new CliError('SVG is malformed (unclosed tags)');
  return out.join('').replace(/>\s+</g, '><').trim();
}
