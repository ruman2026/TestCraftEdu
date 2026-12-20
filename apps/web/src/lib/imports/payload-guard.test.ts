import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The uploaded file (ImportPayload, up to 20 MB) is only opened in a few places: the commit/validate jobs
// (batch.ts), one row's text for the drawer (loaders.ts recordFromPayload) and the failed-rows download.
// List, report and poll queries must never touch it (founder note, P1-S6).
const root = path.resolve(__dirname, '../..');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory()
      ? walk(p)
      : /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n)
        ? [p]
        : [];
  });
}

describe('ImportPayload is read only where it is meant to be', () => {
  const users = walk(root)
    .filter((f) => /\.importPayload\b/.test(readFileSync(f, 'utf8')))
    .map((f) => path.relative(root, f).split(path.sep).join('/'))
    .sort();
  it('only the jobs, the row drawer loader, rollback cleanup and the failed-rows route use it', () => {
    expect(users).toEqual([
      'app/api/admin/imports/[batchId]/failed-rows/route.ts',
      'lib/imports/batch.ts',
      'lib/imports/loaders.ts',
      'lib/imports/rollback.ts',
    ]);
  });
  it('loaders.ts opens it in exactly one function', () => {
    const src = readFileSync(path.join(root, 'lib/imports/loaders.ts'), 'utf8');
    expect(src.match(/importPayload\./g)).toHaveLength(1);
    expect(src.indexOf('importPayload.')).toBeGreaterThan(
      src.indexOf('async function recordFromPayload'),
    );
    expect(src.indexOf('importPayload.')).toBeLessThan(
      src.indexOf('export async function loadRowDetail'),
    );
  });
});
