import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { run, COMMANDS } from './cli';
import { readBatch } from './lib/batch';
import { readStructure } from './lib/structure';

describe('cli skeleton', () => {
  it('registers every PRD F.2 command plus template', () => {
    expect(COMMANDS.map((c) => c.name).sort()).toEqual(
      [
        'apply-review',
        'compare',
        'explain',
        'export',
        'extract',
        'generate-template',
        'lint',
        'normalize',
        'report',
        'sheet2json',
        'solve',
        'template',
        'validate',
      ].sort(),
    );
  });
  it('an unknown command is a usage error', async () => {
    expect(await run(['nope'])).not.toBe(0);
  });
});

describe('batch and structure files', () => {
  it('rejects bad JSON and bad shape, accepts a minimal batch', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-'));
    try {
      const bad = join(dir, 'bad.json');
      await writeFile(bad, '{nope');
      await expect(readBatch(bad)).rejects.toThrow('not valid JSON');
      const empty = join(dir, 'empty.json');
      await writeFile(empty, JSON.stringify({ schemaVersion: '1.0', records: [] }));
      await expect(readBatch(empty)).rejects.toThrow('records');
      const ok = join(dir, 'ok.json');
      await writeFile(
        ok,
        JSON.stringify({ schemaVersion: '1.0', records: [{ importKey: 'a', type: 'MCQ' }] }),
      );
      expect((await readBatch(ok)).records).toHaveLength(1);
      const st = join(dir, 'st.json');
      await writeFile(
        st,
        JSON.stringify({
          subjects: [{ code: 'PHY', papers: [{ paperNo: 1, chapters: [{ chapterNo: 1 }] }] }],
        }),
      );
      expect((await readStructure(st)).subjects[0]?.papers[0]?.chapters[0]?.topics).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
