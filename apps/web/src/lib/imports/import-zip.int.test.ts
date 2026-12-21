import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { uuidv7 } from '@hsc/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { rollbackConfirmInput, wizardStateSchema } from '@/dto/admin/imports.schema';
import { getAssetStore } from './asset-store';
import { createBatch } from './batch';
import { loadHistory, loadReport, loadRowDetail, loadWizardState } from './loaders';
import { readPackage, rewriteFileRefs } from './package';
import {
  admin,
  appearance,
  commit,
  file,
  mapping,
  mcq,
  prisma,
  resetWorld,
  wipe,
} from './test-support';
import { makeZip, PNG_1X1 } from './zip-test-support';

// ZIP packages end to end (assets land in the media library at commit) and the read side of the screens.
let dir: string;
beforeEach(async () => {
  await resetWorld();
  dir = await mkdtemp(path.join(os.tmpdir(), 'hsc-zip-int-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await wipe();
  await prisma.$disconnect();
});

const sha = createHash('sha256').update(PNG_1X1).digest('hex');
const withImage = (n: number) =>
  mcq(n, {
    stem: `প্রশ্ন ${n}: ছবিটি দেখো। ![ডায়াগ্রাম](asset:file:assets/original/d.png)`,
    mappings: [mapping],
    appearances: [appearance(n)],
  });

async function uploadZip(records: unknown[]) {
  const zip = path.join(dir, `p-${Math.random()}.zip`);
  await writeFile(
    zip,
    makeZip({
      'records.json': JSON.stringify(file(records)),
      'manifest.json': JSON.stringify({
        files: [
          {
            path: 'assets/original/d.png',
            sha256: sha,
            bytes: PNG_1X1.length,
            width: 1,
            height: 1,
          },
        ],
      }),
      'assets/original/d.png': PNG_1X1,
    }),
  );
  const store = getAssetStore(); // the store the commit reads
  const batchId = uuidv7();
  const pkg = await readPackage(zip, store, batchId);
  const doc = rewriteFileRefs(JSON.parse(pkg.recordsJson.toString('utf8')), pkg.assets);
  const r = await createBatch(prisma, admin, {
    fileName: 'pkg.zip',
    bytes: Buffer.from(JSON.stringify(doc)),
    assets: pkg.assets,
    batchId,
    fileSha256: sha,
  });
  if (!r.ok) throw new Error(r.error);
  const { runValidation } = await import('./batch');
  await runValidation(prisma, r.batchId);
  return { batchId: r.batchId, store };
}

describe('ZIP package', () => {
  it('dry run sees the packaged image; commit creates the MediaAsset and points the question at it', async () => {
    const { batchId, store } = await uploadZip([withImage(1)]);
    const rows = await prisma.importRow.findMany({ where: { batchId } });
    expect(rows.map((r) => r.action)).toEqual(['CREATE']); // no ASSET_MISSING
    expect(await prisma.mediaAsset.count()).toBe(0); // nothing in the library before commit

    const batch = await commit(batchId);
    expect(batch.status).toBe('COMMITTED');
    const asset = await prisma.mediaAsset.findUniqueOrThrow({ where: { sha256: sha } });
    expect(asset).toMatchObject({ mimeType: 'image/png', widthPx: 1, bytes: PNG_1X1.length });
    expect(await store.has(asset.r2Key)).toBe(true);
    const v = await prisma.questionVersion.findFirstOrThrow({
      select: { stemSource: true },
    });
    expect(v.stemSource).toContain(`asset:${asset.id}`);
    expect(v.stemSource).not.toContain('asset:file:');
    // this original is shown by the question, so it is a library file, byte for byte
    expect(asset.r2Key).toBe(`media/${sha.slice(0, 2)}/${sha}.png`);
    expect(
      createHash('sha256')
        .update((await store.get(asset.r2Key))!)
        .digest('hex'),
    ).toBe(sha);
  });

  it('a path the manifest does not know is ASSET_MISSING on its row, and the rest still import', async () => {
    const bad = mcq(2, { stem: 'প্রশ্ন ২: ![x](asset:file:assets/original/none.png)' });
    const { batchId } = await uploadZip([withImage(1), bad]);
    const rows = await prisma.importRow.findMany({
      where: { batchId },
      orderBy: { rowIndex: 'asc' },
    });
    expect(rows.map((r) => r.action)).toEqual(['CREATE', 'ERROR']);
    expect(JSON.stringify(rows[1]?.messages)).toContain('ASSET_MISSING');
  });
});

describe('read side of ADM-04/05/06 and OV-04', () => {
  it('history, report, wizard state and row detail pass the strict schemas and never expose the file', async () => {
    const { batchId } = await uploadZip([
      withImage(1),
      mcq(2, { stem: 'প্রশ্ন ২: $\\frac{1}{$' }), // KaTeX error
    ]);
    await commit(batchId);

    const hist = await loadHistory(prisma);
    expect(hist.batches).toHaveLength(1);
    expect(hist.batches[0]).toMatchObject({ fileName: 'pkg.zip', status: 'PARTIAL' });
    expect(JSON.stringify(hist)).not.toContain('json');

    const report = await loadReport(prisma, batchId, {});
    expect(report?.rows.map((r) => r.action)).toEqual(['ERROR', 'CREATE']); // errors first
    expect(report?.errorCodes).toEqual([{ code: 'KATEX_PARSE', count: 1 }]);
    const byCode = await loadReport(prisma, batchId, { action: 'ERROR', code: 'KATEX_PARSE' });
    expect(byCode?.rows).toHaveLength(1);
    const none = await loadReport(prisma, batchId, { code: 'NO_SUCH_CODE' });
    expect(none?.rows).toEqual([]);

    const state = await loadWizardState(prisma, batchId);
    expect(() => wizardStateSchema.parse(state)).not.toThrow();
    expect(state?.attentionRows.map((r) => r.action)).toEqual(['ERROR']);

    // The failed-rows file kept after the commit is what the drawer reads; the row is found by import key.
    const errRow = report!.rows[0]!;
    const detail = await loadRowDetail(prisma, batchId, errRow.id);
    expect(detail?.stemText).toContain('\\frac{1}{');
    expect(detail?.optionTexts).toHaveLength(4);
    // a row id from another batch is not found
    expect(
      await loadRowDetail(prisma, '0190a000-0000-7000-8000-000000000001', errRow.id),
    ).toBeNull();
  });

  it('rollback confirmation input is strict', () => {
    expect(
      rollbackConfirmInput.safeParse({
        batchId: '0190a000-0000-7000-8000-000000000001',
        typedName: 'x',
        extra: 1,
      }).success,
    ).toBe(false);
  });
});
