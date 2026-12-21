import { mkdir, readFile, stat, writeFile, rename } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * Where the files of an import package live between upload and commit (and after, as the media library's
 * originals). Content-addressed: the key is derived from the sha256, so putting the same file twice is a no-op
 * and two batches can share a file.
 *
 * Only the filesystem implementation exists. The production adapter for R2 is a later change: it needs the S3
 * client dependency and bucket credentials, which are the founder's call (CLAUDE.md "no new dependencies" /
 * "large files go to R2"). Web and worker must share the directory (a volume), or the R2 adapter replaces it.
 */
export interface AssetStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  has(key: string): Promise<boolean>;
  /** The stored bytes, or null when the key is unknown. */
  get(key: string): Promise<Uint8Array | null>;
}

export interface StagedAsset {
  sha256: string;
  path: string;
  bytes: number;
  mimeType: string;
  ext: string;
  key: string;
  widthPx: number | null;
  heightPx: number | null;
}

export const assetKey = (sha256: string, ext: string): string => `import/${sha256}.${ext}`;

export function createFsAssetStore(dir: string): AssetStore {
  const resolve = (key: string) => {
    const full = path.resolve(dir, key);
    // Keys are generated from hex digests; this is belt and braces against traversal.
    if (!full.startsWith(path.resolve(dir) + path.sep)) throw new Error('bad asset key');
    return full;
  };
  return {
    async put(key, bytes) {
      const full = resolve(key);
      await mkdir(path.dirname(full), { recursive: true });
      const tmp = `${full}.${process.pid}.tmp`;
      await writeFile(tmp, bytes);
      await rename(tmp, full);
    },
    async has(key) {
      try {
        return (await stat(resolve(key))).isFile();
      } catch {
        return false;
      }
    },
    async get(key) {
      try {
        return await readFile(resolve(key));
      } catch {
        return null;
      }
    },
  };
}

let shared: AssetStore | undefined;
export function getAssetStore(): AssetStore {
  shared ??= createFsAssetStore(
    process.env['ASSET_STORE_DIR'] ?? path.join(os.tmpdir(), 'hsc-assets'),
  );
  return shared;
}
