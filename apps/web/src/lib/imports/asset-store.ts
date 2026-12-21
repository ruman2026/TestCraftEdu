import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile, rename } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseAssetStoreEnv } from '@hsc/runtime';
import { createR2AssetStore } from './r2-store';

/**
 * Where image files live (PRD D.3.5). Three key spaces, content-addressed by sha256:
 *   imports/<batchId>/<sha>.<ext>   staging between upload and commit (private)
 *   media/<2 hex>/<sha>.<ext>       the media library; its URL `/media/…` is written into version HTML (public later)
 *   originals/<2 hex>/<sha>.<ext>   the unchanged source files from `assets/original/` (private, never served)
 * Production uses R2 (r2-store.ts); the filesystem store is for development and tests.
 */
export interface StoredObject {
  key: string;
  modifiedAt: Date;
}

export interface AssetStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  has(key: string): Promise<boolean>;
  /** The stored bytes, or null when the key is unknown. */
  get(key: string): Promise<Uint8Array | null>;
  /** False when the source does not exist. */
  copy(from: string, to: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  /** Every object under a key space, in pages of at most 1,000. `prefix` ends with `/`. */
  list(prefix: string): AsyncIterable<StoredObject[]>;
}

export interface StagedAsset {
  sha256: string;
  path: string;
  bytes: number;
  mimeType: string;
  ext: string;
  /** Staging key (`imports/<batchId>/…`). */
  key: string;
  widthPx: number | null;
  heightPx: number | null;
  /** True when every file in the package with these bytes is under `assets/original/`. */
  original?: boolean;
}

export const ORIGINALS_PREFIX = 'originals/';
export const stagingPrefix = (batchId: string): string => `imports/${batchId}/`;
export const stagingKey = (batchId: string, sha256: string, ext: string): string =>
  `${stagingPrefix(batchId)}${sha256}.${ext}`;
/** The permanent key of a file. It is stored in `MediaAsset.r2Key` and never changes. */
export const libraryKey = (a: { sha256: string; ext: string; original?: boolean }): string =>
  `${a.original ? ORIGINALS_PREFIX : 'media/'}${a.sha256.slice(0, 2)}/${a.sha256}.${a.ext}`;

export function createFsAssetStore(dir: string): AssetStore {
  const root = path.resolve(dir);
  const resolve = (key: string) => {
    const full = path.resolve(root, key);
    // Keys are generated from hex digests; this is belt and braces against traversal.
    if (!full.startsWith(root + path.sep)) throw new Error('bad asset key');
    return full;
  };
  async function write(key: string, fill: (tmp: string) => Promise<void>) {
    const full = resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    const tmp = `${full}.${process.pid}.tmp`;
    await fill(tmp);
    await rename(tmp, full);
  }
  const has = async (key: string) => {
    try {
      return (await stat(resolve(key))).isFile();
    } catch {
      return false;
    }
  };
  return {
    put: (key, bytes) => write(key, (tmp) => writeFile(tmp, bytes)),
    has,
    async get(key) {
      try {
        return await readFile(resolve(key));
      } catch {
        return null;
      }
    },
    async copy(from, to) {
      if (!(await has(from))) return false;
      await write(to, (tmp) => copyFile(resolve(from), tmp));
      return true;
    },
    async delete(key) {
      await rm(resolve(key), { force: true });
    },
    async *list(prefix) {
      const base = resolve(prefix);
      let names: string[];
      try {
        names = await readdir(base, { recursive: true });
      } catch {
        return;
      }
      let page: StoredObject[] = [];
      for (const name of names) {
        const info = await stat(path.join(base, name)).catch(() => null);
        if (!info?.isFile()) continue;
        page.push({ key: prefix + name.split(path.sep).join('/'), modifiedAt: info.mtime });
        if (page.length === 1000) {
          yield page;
          page = [];
        }
      }
      if (page.length) yield page;
    },
  };
}

/** One directory per database, so dev, tests and E2E never see (or clean up) each other's files. */
function defaultDir(): string {
  const db = /\/([A-Za-z0-9_-]+)(\?|$)/.exec(process.env['DATABASE_URL'] ?? '')?.[1];
  return path.join(os.tmpdir(), 'hsc-assets', db ?? 'default');
}

let shared: AssetStore | undefined;
export function getAssetStore(): AssetStore {
  if (shared) return shared;
  const env = parseAssetStoreEnv(process.env);
  shared = env.r2 ? createR2AssetStore(env.r2) : createFsAssetStore(env.dir ?? defaultDir());
  return shared;
}
