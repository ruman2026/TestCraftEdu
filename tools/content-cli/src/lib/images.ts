import sharp from 'sharp';
import { CliError } from './batch';

export const MIN_WIDTH_PX = 300;
export const MAX_ORIGINAL_BYTES = 2 * 1024 * 1024;
export const MAX_WEB_WIDTH_PX = 800;
export const WEBP_QUALITY = 82;
export const RASTER_EXT = new Set(['png', 'jpg', 'jpeg', 'webp']);
export const IMAGE_EXT = new Set([...RASTER_EXT, 'svg']);

export interface WebDerivative {
  data: Buffer;
  width: number;
  height: number;
  hasAlpha: boolean;
}

/** Pixel size of a raster; throws CliError on a file sharp cannot read. */
export async function rasterSize(buf: Buffer): Promise<{ width: number; height: number }> {
  try {
    const m = await sharp(buf).metadata();
    if (!m.width || !m.height) throw new Error('no size');
    // EXIF orientation 5–8 swaps the displayed axes
    return m.orientation && m.orientation >= 5
      ? { width: m.height, height: m.width }
      : { width: m.width, height: m.height };
  } catch {
    throw new CliError('cannot read the image');
  }
}

/**
 * WebP derivative (PRD F.7): at most 800 px wide, never upscaled, aspect ratio kept, quality 82, metadata stripped.
 * Transparency is preserved: an image with an alpha channel keeps it (lossless alpha); it is never flattened onto white.
 */
export async function makeWebDerivative(buf: Buffer): Promise<WebDerivative> {
  const pipeline = sharp(buf)
    .rotate() // apply EXIF orientation, then metadata is dropped on output
    .resize({ width: MAX_WEB_WIDTH_PX, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY, alphaQuality: 100 });
  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
  const meta = await sharp(data).metadata();
  return { data, width: info.width, height: info.height, hasAlpha: meta.hasAlpha === true };
}
