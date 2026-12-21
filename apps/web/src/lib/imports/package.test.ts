import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFsAssetStore } from './asset-store';
import { PackageError, readPackage, rewriteFileRefs } from './package';
import { makeZip, PNG_1X1 } from './zip-test-support';

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-pkg-test-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

async function pack(files: Record<string, Buffer | string>, name = 'p.zip') {
  const f = path.join(dir, name);
  await writeFile(f, makeZip(files));
  return f;
}
const store = () => createFsAssetStore(path.join(dir, 'store'));
const manifest = (files: Array<Record<string, unknown>>) => JSON.stringify({ files });
const entry = (p: string, b: Buffer, over: Record<string, unknown> = {}) => ({
  path: p,
  sha256: sha(b),
  bytes: b.length,
  width: 1,
  height: 1,
  ...over,
});
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'none';
  } catch (e) {
    return e instanceof PackageError ? e.code : `other:${String(e)}`;
  }
};

const BATCH = '0190a000-0000-7000-8000-00000000000b';

describe('readPackage (QUESTION_DATA_FORMAT §1)', () => {
  it('reads records, verifies every file against the manifest and stores them by hash', async () => {
    const s = store();
    const f = await pack({
      'records.json': '{"records":[]}',
      'manifest.json': manifest([entry('assets/original/d.png', PNG_1X1)]),
      'assets/original/d.png': PNG_1X1,
    });
    const r = await readPackage(f, s, BATCH);
    expect(r.recordsJson.toString()).toBe('{"records":[]}');
    expect(r.assets).toEqual([
      expect.objectContaining({
        sha256: sha(PNG_1X1),
        path: 'assets/original/d.png',
        mimeType: 'image/png',
        key: `imports/${BATCH}/${sha(PNG_1X1)}.png`,
        widthPx: 1,
      }),
    ]);
    expect(await s.has(`imports/${BATCH}/${sha(PNG_1X1)}.png`)).toBe(true);
  });

  it('accepts a package with no assets and no manifest', async () => {
    const r = await readPackage(await pack({ 'records.json': '{}' }), store(), BATCH);
    expect(r.assets).toEqual([]);
  });

  it('ASSET_HASH_MISMATCH: a file whose content is not what the manifest says', async () => {
    const f = await pack({
      'records.json': '{}',
      'manifest.json': manifest([
        entry('assets/original/d.png', PNG_1X1, { sha256: 'a'.repeat(64) }),
      ]),
      'assets/original/d.png': PNG_1X1,
    });
    expect(await code(readPackage(f, store(), BATCH))).toBe('ASSET_HASH_MISMATCH');
  });

  it('ASSET_HASH_MISMATCH: a file the manifest does not list, and a listed file that is missing', async () => {
    const extra = await pack({
      'records.json': '{}',
      'manifest.json': manifest([]),
      'assets/original/d.png': PNG_1X1,
    });
    expect(await code(readPackage(extra, store(), BATCH))).toBe('ASSET_HASH_MISMATCH');
    const missing = await pack({
      'records.json': '{}',
      'manifest.json': manifest([entry('assets/original/d.png', PNG_1X1)]),
    });
    expect(await code(readPackage(missing, store(), BATCH))).toBe('ASSET_HASH_MISMATCH');
  });

  it('refuses a missing records.json, a missing manifest, an oversize image and unsafe names', async () => {
    expect(await code(readPackage(await pack({ 'a.txt': 'x' }), store(), BATCH))).toBe(
      'RECORDS_MISSING',
    );
    expect(
      await code(
        readPackage(
          await pack({ 'records.json': '{}', 'assets/original/d.png': PNG_1X1 }),
          store(),
          BATCH,
        ),
      ),
    ).toBe('MANIFEST_MISSING');
    const big = Buffer.alloc(2 * 1024 * 1024 + 1, 1);
    expect(
      await code(
        readPackage(
          await pack({
            'records.json': '{}',
            'manifest.json': manifest([entry('assets/original/big.png', big)]),
            'assets/original/big.png': big,
          }),
          store(),
          BATCH,
        ),
      ),
    ).toBe('ASSET_TOO_LARGE');
    expect(
      await code(
        readPackage(await pack({ 'records.json': '{}', '../evil.txt': 'x' }), store(), BATCH),
      ),
    ).toBe('PACKAGE_INVALID');
  });

  it('refuses something that is not a ZIP', async () => {
    const f = path.join(dir, 'junk.zip');
    await writeFile(f, 'this is not a zip');
    expect(await code(readPackage(f, store(), BATCH))).toBe('PACKAGE_INVALID');
  });
});

describe('rewriteFileRefs', () => {
  const assets = [
    { sha256: 'b'.repeat(64), path: 'assets/original/d.png' },
  ] as unknown as Parameters<typeof rewriteFileRefs>[1];
  it('turns file references in text and in assets[].ref into sha256 references', () => {
    const doc = {
      records: [
        {
          stem: 'ছবি ![x](asset:file:assets/original/d.png) আর ![y](asset:file:assets/nope.png)',
          assets: [{ ref: 'file:./assets/original/d.png' }],
        },
      ],
    };
    expect(rewriteFileRefs(doc, assets)).toEqual({
      records: [
        {
          stem: `ছবি ![x](asset:sha256:${'b'.repeat(64)}) আর ![y](asset:file:assets/nope.png)`,
          assets: [{ ref: `sha256:${'b'.repeat(64)}` }],
        },
      ],
    });
  });
});
