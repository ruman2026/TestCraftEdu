import katex from 'katex';
import 'katex/contrib/mhchem';
import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';

/** The one KaTeX version used by the app and the content CLI (pinned exactly in package.json). */
export const KATEX_VERSION: string = katex.version;

export type McqFormat = 'STANDARD' | 'MULTIPLE_COMPLETION';

export interface AssetRef {
  id: string;
  sha256: string;
  /** Public URL (Cloudflare-cached custom domain, PRD D.3.5). */
  url: string;
  widthPx?: number | null;
  heightPx?: number | null;
  altText?: string | null;
}

export interface RenderOptions {
  mcqFormat?: McqFormat | null;
  /** Resolve the part after `asset:` (an asset id). Null = the asset does not exist. */
  resolveAsset?: (ref: string) => AssetRef | null;
}

export interface RenderIssue {
  code: 'KATEX_ERROR' | 'ASSET_MISSING' | 'IMAGE_NOT_ASSET' | 'TOO_LONG';
  message: string;
  /** The offending formula or image reference, for the row error (PRD B.1 criterion 6). */
  snippet?: string;
}

export interface RenderResult {
  html: string;
  issues: RenderIssue[];
  assets: AssetRef[];
  /** Non-fatal KaTeX `strict: "warn"` messages. */
  warnings: string[];
}

export const MAX_RICH_LENGTH = 20_000;

/** Macro allow-list (PRD F.7). A fresh copy is passed per call because KaTeX mutates the object (`\gdef`). */
const MACROS: Readonly<Record<string, string>> = {
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
};

// Private-use delimiters: trusted fragments (KaTeX output, <img>) are swapped in AFTER Markdown and
// sanitising, so the sanitiser can never strip KaTeX's inline styles or MathML (PRD K.9).
const OPEN = '\uE000';
const CLOSE = '\uE001';
const PLACEHOLDER = new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g');

function esc(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'strong',
    'em',
    'ul',
    'ol',
    'li',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  allowedAttributes: { ol: ['type', 'start', 'class'] },
  allowedClasses: { ol: ['stmts'] },
  disallowedTagsMode: 'discard',
};

/** Index of the closing `}` that balances the `{` at `open`, or -1. */
function matchBrace(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') {
      i++;
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

interface Ctx {
  fragments: string[];
  issues: RenderIssue[];
  warnings: string[];
  assets: Map<string, AssetRef>;
}

function renderMath(expr: string, display: boolean, ctx: Ctx): string {
  try {
    return katex.renderToString(expr, {
      displayMode: display,
      throwOnError: true,
      // Untrusted commands (\href, \includegraphics, \url...) are refused and surfaced as an error:
      // KaTeX would otherwise silently render them as red source text.
      trust: (context: { command: string }) => {
        ctx.issues.push({
          code: 'KATEX_ERROR',
          message: `command ${context.command} is not allowed`,
          snippet: expr.length > 120 ? `${expr.slice(0, 120)}…` : expr,
        });
        return false;
      },
      maxExpand: 1000,
      output: 'htmlAndMathml',
      macros: { ...MACROS },
      // strict "warn" semantics: record, do not fail (Bengali inside \text is the common case).
      strict: (code: string, msg: string) => {
        ctx.warnings.push(`${code}: ${msg}`);
        return 'ignore';
      },
    });
  } catch (e) {
    ctx.issues.push({
      code: 'KATEX_ERROR',
      message: e instanceof Error ? e.message : String(e),
      snippet: expr.length > 120 ? `${expr.slice(0, 120)}…` : expr,
    });
    return `<span class="katex-error">${esc(expr)}</span>`;
  }
}

function addFragment(ctx: Ctx, html: string): string {
  ctx.fragments.push(html);
  return `${OPEN}${ctx.fragments.length - 1}${CLOSE}`;
}

/** Replace `$$…$$`, `$…$` and bare `\ce{…}` by placeholders holding pre-rendered KaTeX. */
function extractMath(src: string, ctx: Ctx): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;
    if (c === '\\' && src[i + 1] === '$') {
      out += '\\$';
      i += 2;
      continue;
    }
    if (c === '$' && src[i + 1] === '$') {
      const end = src.indexOf('$$', i + 2);
      if (end > i + 2) {
        out += addFragment(ctx, renderMath(src.slice(i + 2, end).trim(), true, ctx));
        i = end + 2;
        continue;
      }
    }
    if (c === '$' && src[i + 1] !== undefined && !/\s/.test(src[i + 1] as string)) {
      let j = i + 1;
      let found = -1;
      while (j < src.length && src[j] !== '\n') {
        if (src[j] === '\\') j += 2;
        else if (src[j] === '$') {
          found = j;
          break;
        } else j++;
      }
      if (found > i + 1 && !/\s/.test(src[found - 1] as string)) {
        out += addFragment(ctx, renderMath(src.slice(i + 1, found), false, ctx));
        i = found + 1;
        continue;
      }
    }
    if (c === '\\' && src.startsWith('\\ce{', i)) {
      const close = matchBrace(src, i + 3);
      if (close > 0) {
        out += addFragment(ctx, renderMath(src.slice(i, close + 1), false, ctx));
        i = close + 1;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

const ROMAN: Record<string, number> = {
  i: 1,
  ii: 2,
  iii: 3,
  iv: 4,
  v: 5,
  vi: 6,
  vii: 7,
  viii: 8,
  ix: 9,
  x: 10,
};
const ROMAN_LINE = /^(i{1,3}|iv|v|vi{1,3}|ix|x)\.\s+(\S.*)$/;

/** বহুপদী সমাপ্তিসূচক: consecutive `i.`/`ii.`/`iii.` lines become one ordered list (QUESTION_DATA_FORMAT §2.1). */
type Md = InstanceType<typeof MarkdownIt>;
function renderMultipleCompletion(md: Md, text: string): string {
  const lines = text.split('\n');
  const html: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length > 0) html.push(md.render(para.join('\n')));
    para = [];
  };
  for (let i = 0; i < lines.length;) {
    const first = ROMAN_LINE.exec(lines[i] as string);
    if (first) {
      const run: RegExpExecArray[] = [first];
      let j = i + 1;
      for (; j < lines.length; j++) {
        const m = ROMAN_LINE.exec(lines[j] as string);
        if (!m) break;
        run.push(m);
      }
      if (run.length >= 2) {
        flush();
        const start = ROMAN[first[1] as string] ?? 1;
        const items = run.map((m) => `<li>${md.renderInline(m[2] as string)}</li>`).join('');
        html.push(
          `<ol class="stmts" type="i"${start === 1 ? '' : ` start="${start}"`}>${items}</ol>`,
        );
        i = j;
        continue;
      }
    }
    para.push(lines[i] as string);
    i++;
  }
  flush();
  return html.join('\n');
}

/**
 * Rich text → sanitized HTML. Order matters: math is rendered by KaTeX and parked behind placeholders,
 * the rest goes through Markdown (raw HTML disabled) and the sanitiser, and only then are the trusted
 * KaTeX/`<img>` fragments spliced back in. Never run the sanitiser over KaTeX output.
 */
export function renderRich(source: string, opts: RenderOptions = {}): RenderResult {
  const ctx: Ctx = { fragments: [], issues: [], warnings: [], assets: new Map() };
  if (source.length > MAX_RICH_LENGTH) {
    ctx.issues.push({ code: 'TOO_LONG', message: `longer than ${MAX_RICH_LENGTH} characters` });
    return { html: '', issues: ctx.issues, assets: [], warnings: [] };
  }
  const clean = source.replaceAll(OPEN, '').replaceAll(CLOSE, '');
  const withMath = extractMath(clean, ctx);

  // paragraphs, line breaks, **bold**, *italic*, pipe tables, lists, images (QUESTION_DATA_FORMAT §2)
  const md = new MarkdownIt('zero', {
    html: false,
    breaks: true,
    linkify: false,
    typographer: false,
  });
  md.enable(['list', 'table', 'emphasis', 'newline', 'escape', 'image']);
  md.renderer.rules['image'] = (tokens, idx) => {
    const t = tokens[idx];
    if (!t) return '';
    const src = String(t.attrGet('src') ?? '');
    const alt = t.content;
    if (!src.startsWith('asset:')) {
      ctx.issues.push({
        code: 'IMAGE_NOT_ASSET',
        message: 'images must reference asset:<id>',
        snippet: src,
      });
      return esc(alt);
    }
    const ref = src.slice('asset:'.length);
    const asset = opts.resolveAsset?.(ref) ?? null;
    if (!asset) {
      ctx.issues.push({
        code: 'ASSET_MISSING',
        message: `asset ${ref} does not exist`,
        snippet: src,
      });
      return esc(alt);
    }
    ctx.assets.set(asset.id, asset);
    const size =
      asset.widthPx && asset.heightPx ? ` width="${asset.widthPx}" height="${asset.heightPx}"` : '';
    return addFragment(
      ctx,
      `<img src="${esc(asset.url)}" alt="${esc(alt || asset.altText || '')}" loading="lazy" decoding="async"${size}>`,
    );
  };

  const rawHtml =
    opts.mcqFormat === 'MULTIPLE_COMPLETION'
      ? renderMultipleCompletion(md, withMath)
      : md.render(withMath);
  const safe = sanitizeHtml(rawHtml, SANITIZE);
  const html = safe.replace(PLACEHOLDER, (_, n: string) => ctx.fragments[Number(n)] ?? '').trim();
  return { html, issues: ctx.issues, assets: [...ctx.assets.values()], warnings: ctx.warnings };
}
