import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** What a cached reply is valid for. Any change (another model, prompt, DPI, section hint…) is a miss. */
export interface CacheKey {
  inputSha: string;
  page: number;
  dpi: number;
  model: string;
  promptVersion: string;
  visionMaxPx: number;
  section: string;
}

/**
 * Page-level checkpoints under `<output dir>/.extract-cache/<input hash>/`. The cache root gets its own
 * `.gitignore` (`*`) so it can never be committed wherever the operator points `-o`, and `export` only reads files
 * a record references, so it is never packaged.
 */
export class ExtractCache {
  readonly dir: string;
  constructor(outDir: string, inputSha: string) {
    this.dir = join(outDir, '.extract-cache', inputSha.slice(0, 16));
  }
  private async ensure(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, '..', '.gitignore'), '*\n');
  }
  private file(page: number) {
    return join(this.dir, `page-${String(page).padStart(4, '0')}.json`);
  }
  async get(key: CacheKey): Promise<string | null> {
    try {
      const j = JSON.parse(await readFile(this.file(key.page), 'utf8')) as {
        key?: CacheKey;
        raw?: string;
      };
      return j.raw && JSON.stringify(j.key) === JSON.stringify(key) ? j.raw : null;
    } catch {
      return null;
    }
  }
  async put(key: CacheKey, raw: string): Promise<void> {
    await this.ensure();
    await writeFile(this.file(key.page), JSON.stringify({ key, raw }));
  }
  /** sha256 of each figure file the CLI wrote itself, so a hand-replaced file can be told apart from our own. */
  async readFigures(): Promise<Record<string, string>> {
    try {
      return JSON.parse(await readFile(join(this.dir, 'figures.json'), 'utf8')) as Record<
        string,
        string
      >;
    } catch {
      return {};
    }
  }
  async writeFigures(m: Record<string, string>): Promise<void> {
    await this.ensure();
    await writeFile(join(this.dir, 'figures.json'), JSON.stringify(m, null, 2));
  }
}

export const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
