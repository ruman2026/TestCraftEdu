import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import sharp from 'sharp';
import { CliError } from '../lib/batch';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);
/** A page render is capped at this many pixels (a poster-size PDF page must not exhaust memory). */
export const MAX_RENDER_PIXELS = 40_000_000;

export interface PageSource {
  /** sha256 of the input (the PDF, or every image file in page order): the cache key. */
  inputSha: string;
  count: number;
  /** Full-resolution PNG of a 1-based page. */
  render(page: number, dpi: number): Promise<Buffer>;
  close(): Promise<void>;
}

/** "1-4,7,9-" (1-based, inclusive; an open end means "to the last page") → sorted page numbers within 1..count. */
export function parsePages(spec: string | undefined, count: number): number[] {
  if (!spec) return Array.from({ length: count }, (_, i) => i + 1);
  const out = new Set<number>();
  for (const part of spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const m = /^(\d+)(?:-(\d*))?$/.exec(part);
    if (!m) throw new CliError(`--pages "${spec}": "${part}" is not a number or a range like 2-5`);
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : m[2] === '' ? count : Number(m[2]);
    if (from < 1 || to < from) throw new CliError(`--pages "${spec}": bad range "${part}"`);
    for (let p = from; p <= Math.min(to, count); p++) out.add(p);
  }
  if (!out.size) throw new CliError(`--pages "${spec}" selects no page (the input has ${count})`);
  return [...out].sort((a, b) => a - b);
}

const natural = new Intl.Collator('en', { numeric: true });

async function imagePages(dir: string): Promise<PageSource> {
  const files = (await readdir(dir))
    .filter((f) => IMAGE_EXT.has(extname(f).toLowerCase()))
    .sort(natural.compare);
  if (!files.length) throw new CliError(`${dir} has no png, jpg, jpeg or webp pages`);
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(await readFile(join(dir, f)));
  return {
    inputSha: hash.digest('hex'),
    count: files.length,
    async render(page) {
      const f = files[page - 1];
      if (!f) throw new CliError(`no page ${page}`);
      // honour EXIF orientation; the page is used as given (no re-scaling: crops use its real pixels)
      return sharp(await readFile(join(dir, f)))
        .rotate()
        .png()
        .toBuffer();
    },
    async close() {},
  };
}

type PdfDoc = {
  numPages: number;
  getPage(n: number): Promise<{
    getViewport(o: { scale: number }): { width: number; height: number };
    render(o: Record<string, unknown>): { promise: Promise<void> };
    cleanup(): void;
  }>;
};

async function pdfPages(file: string): Promise<PageSource> {
  const bytes = await readFile(file);
  // The legacy build runs on plain Node; @napi-rs/canvas (prebuilt binaries) is what it draws on.
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as {
    getDocument(o: Record<string, unknown>): { promise: Promise<PdfDoc>; destroy(): Promise<void> };
  };
  let fontUrl: string | undefined;
  try {
    const pkg = createRequire(import.meta.url).resolve('pdfjs-dist/package.json');
    fontUrl = pathToFileURL(join(dirname(pkg), 'standard_fonts') + '/').href;
  } catch {
    fontUrl = undefined; // only matters for PDFs that rely on non-embedded standard fonts
  }
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    standardFontDataUrl: fontUrl,
    verbosity: 0,
  });
  let doc: PdfDoc;
  try {
    doc = await task.promise;
  } catch {
    throw new CliError(`${file} is not a readable PDF`);
  }
  return {
    inputSha: createHash('sha256').update(bytes).digest('hex'),
    count: doc.numPages,
    async render(pageNo, dpi) {
      const page = await doc.getPage(pageNo);
      try {
        let scale = dpi / 72;
        const probe = page.getViewport({ scale });
        if (probe.width * probe.height > MAX_RENDER_PIXELS)
          scale *= Math.sqrt(MAX_RENDER_PIXELS / (probe.width * probe.height));
        const vp = page.getViewport({ scale });
        const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        return canvas.toBuffer('image/png');
      } finally {
        page.cleanup();
      }
    },
    close: () => task.destroy(),
  };
}

/** A PDF file or a folder of page images. */
export async function openPages(input: string): Promise<PageSource> {
  let s;
  try {
    s = await stat(input);
  } catch {
    throw new CliError(`Cannot read ${input}`);
  }
  if (s.isDirectory()) return imagePages(input);
  if (extname(input).toLowerCase() === '.pdf') return pdfPages(input);
  throw new CliError(`${input} must be a .pdf or a folder of page images`);
}
