import sharp from 'sharp';
import { MIN_WIDTH_PX } from '../lib/images';

/** Vision boxes are `[ymin, xmin, ymax, xmax]` on a 0–1000 scale, relative to the page image. */
export type Box2d = readonly [number, number, number, number];

export interface PixelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type CropFlag =
  'INVALID_BOX' | 'OUT_OF_RANGE' | 'TINY_BOX' | 'HUGE_BOX' | 'NARROW' | 'BLANK_CROP' | 'OVERLAP';

export const CROP_DEFAULTS = {
  padFraction: 0.015,
  trimThreshold: 12,
  trimMarginPx: 8,
  tinyArea: 0.002,
  hugeArea: 0.9,
  overlapIou: 0.5,
  rangeTolerance: 20,
};

const FLAG_TEXT: Record<CropFlag, string> = {
  INVALID_BOX:
    'the box is not usable (not numbers, or max ≤ min); no crop was made: add the figure by hand',
  OUT_OF_RANGE: 'the box reaches outside the page; it was clamped',
  TINY_BOX: 'the box is under 0.2% of the page: probably not a diagram',
  HUGE_BOX: 'the box covers over 90% of the page: probably the whole page, not one figure',
  NARROW: `the crop is under ${MIN_WIDTH_PX} px wide (export will refuse it): use a higher --dpi or replace the file by hand`,
  BLANK_CROP: 'the crop is blank; the untrimmed box was kept',
  OVERLAP: 'this box overlaps another figure on the page by more than 50%',
};
export const flagText = (f: CropFlag) => FLAG_TEXT[f];

const valid = (b: readonly number[]): b is [number, number, number, number] =>
  b.length === 4 && b.every((n) => Number.isFinite(n));

/** Static checks that need only the box (and the page size). */
export function boxFlags(box: readonly number[]): CropFlag[] {
  if (!valid(box)) return ['INVALID_BOX'];
  const [y0, x0, y1, x1] = box;
  if (y1 <= y0 || x1 <= x0) return ['INVALID_BOX'];
  const flags: CropFlag[] = [];
  const t = CROP_DEFAULTS.rangeTolerance;
  if ([y0, x0].some((n) => n < -t) || [y1, x1].some((n) => n > 1000 + t))
    flags.push('OUT_OF_RANGE');
  const area =
    ((Math.min(y1, 1000) - Math.max(y0, 0)) * (Math.min(x1, 1000) - Math.max(x0, 0))) / 1_000_000;
  if (area < CROP_DEFAULTS.tinyArea) flags.push('TINY_BOX');
  if (area > CROP_DEFAULTS.hugeArea) flags.push('HUGE_BOX');
  return flags;
}

/** 0–1000 box → pixel rectangle on a page of `w × h`, padded by `padFraction` of the box size and clamped to the page. */
export function boxToPixels(
  box: Box2d,
  w: number,
  h: number,
  padFraction = CROP_DEFAULTS.padFraction,
): PixelRect | null {
  if (!valid(box)) return null;
  const [y0, x0, y1, x1] = box;
  if (y1 <= y0 || x1 <= x0) return null;
  const padY = (y1 - y0) * padFraction;
  const padX = (x1 - x0) * padFraction;
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  const top = Math.floor(clamp(((y0 - padY) / 1000) * h, h));
  const left = Math.floor(clamp(((x0 - padX) / 1000) * w, w));
  const bottom = Math.ceil(clamp(((y1 + padY) / 1000) * h, h));
  const right = Math.ceil(clamp(((x1 + padX) / 1000) * w, w));
  if (bottom - top < 1 || right - left < 1) return null;
  return { left, top, width: right - left, height: bottom - top };
}

/** Intersection over union of two boxes (same 0–1000 space). */
export function iou(a: Box2d, b: Box2d): number {
  if (!valid(a) || !valid(b)) return 0;
  const iy = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const ix = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = iy * ix;
  const union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
  return union > 0 ? inter / union : 0;
}

/** For each box, whether it overlaps any other box in the list by more than the threshold. */
export function overlapping(boxes: readonly Box2d[]): boolean[] {
  return boxes.map((a, i) => boxes.some((b, j) => i !== j && iou(a, b) > CROP_DEFAULTS.overlapIou));
}

export interface CropResult {
  data: Buffer;
  width: number;
  height: number;
  flags: CropFlag[];
}

/**
 * Crops one figure from a full-resolution page PNG: pad, clamp, optionally trim the outer white space (then give it a
 * small even margin back), encode as PNG. Deterministic for the same input. Returns null when the box is unusable.
 */
export async function cropFigure(
  page: Buffer,
  box: Box2d,
  o: { trim?: boolean } = {},
): Promise<CropResult | null> {
  const flags = boxFlags(box);
  if (flags.includes('INVALID_BOX')) return null;
  const meta = await sharp(page).metadata();
  const rect = boxToPixels(box, meta.width ?? 0, meta.height ?? 0);
  if (!rect) return null;
  const cropped = await sharp(page).extract(rect).png().toBuffer();
  let out = cropped;
  const st = await sharp(cropped).stats();
  const blank = st.channels.slice(0, 3).every((c) => c.min >= 250);
  if (blank) flags.push('BLANK_CROP');
  else if (o.trim !== false) {
    try {
      const trimmed = await sharp(cropped)
        .trim({ background: '#ffffff', threshold: CROP_DEFAULTS.trimThreshold })
        .toBuffer({ resolveWithObject: true });
      if (trimmed.info.width < 10 || trimmed.info.height < 10) flags.push('BLANK_CROP');
      else {
        const m = CROP_DEFAULTS.trimMarginPx;
        out = await sharp(trimmed.data)
          .extend({ top: m, bottom: m, left: m, right: m, background: '#ffffff' })
          .png()
          .toBuffer();
      }
    } catch {
      flags.push('BLANK_CROP'); // an entirely white crop makes trim() fail
    }
  }
  const info = await sharp(out).metadata();
  const width = info.width ?? 0;
  if (width < MIN_WIDTH_PX) flags.push('NARROW');
  return { data: out, width, height: info.height ?? 0, flags };
}
