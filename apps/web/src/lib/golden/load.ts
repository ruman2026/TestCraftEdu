import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { makeZip } from '@/lib/imports/zip-test-support';

// Test support only (never imported by app code): loads the Golden Dataset (PRD N.3).
//   fixtures/golden/real/    git-ignored, the 50 hand-checked questions (CLI export layout, unzipped). Preferred when present.
//   fixtures/golden/sample/  committed structural fixture (isSample, verified:false), the fallback.
// Same layout in both: records.json, manifest.json, dataset.json, assets/**.
// The negative files (Bijoy stem, broken formula) are structural, not content: they always come from sample/,
// so a real/ folder needs no negative/ of its own.
// Tests read every answer / explanation string they assert on from the loaded set, never from literals, so
// the real set drops in without touching a test (CLAUDE.md: never treat sample data as verified).

export const GOLDEN_ROOT = path.resolve(import.meta.dirname, '../../../../../fixtures/golden');

export interface GoldenRecord {
  importKey: string;
  type: 'MCQ' | 'CQ';
  language: 'BN' | 'EN';
  stem: string;
  isSample?: boolean;
  examOnly?: boolean;
  mcqFormat?: 'STANDARD' | 'MULTIPLE_COMPLETION';
  stimulus?: { stimulusKey: string; order: number } | null;
  options?: Array<{ text: string }>;
  answer?: { correctOption: number; keySource: string };
  explanation?: Record<string, unknown>;
  subQuestions?: Array<{
    label: string;
    prompt: string;
    marks: number;
    answer?: { text: string };
  }>;
  mappings?: unknown[];
  appearances?: Array<{
    body: string;
    year: number;
    section: string;
    syllabusVariant?: string | null;
    subject?: string;
    paper?: number | null;
  }>;
  family?: { familyKey: string } | null;
  [k: string]: unknown;
}

export interface GoldenDoc {
  schemaVersion: string;
  mode: string;
  batchLabel?: string;
  stimuli?: Array<{ stimulusKey: string; body: string; [k: string]: unknown }>;
  records: GoldenRecord[];
}

export interface GoldenSet {
  kind: 'real' | 'sample';
  dir: string;
  isSample: boolean;
  verified: boolean;
  doc: GoldenDoc;
  manifest: { files: Array<{ path: string; sha256: string; bytes: number }> };
  /** Package files by archive path (assets/…), without records.json / manifest.json. */
  assets: Record<string, Buffer>;
  /** Files that import must reject (Bijoy, broken formula). Parsed JSON by file name. */
  negative: Record<string, unknown>;
}

function walk(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory()
      ? walk(p, base)
      : [path.relative(base, p).replaceAll('\\', '/')];
  });
}

function readSet(kind: 'real' | 'sample'): GoldenSet {
  const dir = path.join(GOLDEN_ROOT, kind);
  const readJson = (rel: string): unknown => JSON.parse(readFileSync(path.join(dir, rel), 'utf8'));
  const meta = readJson('dataset.json') as { isSample?: boolean; verified?: boolean };
  const assets: Record<string, Buffer> = {};
  if (existsSync(path.join(dir, 'assets')))
    for (const rel of walk(path.join(dir, 'assets'), dir))
      assets[rel] = readFileSync(path.join(dir, rel));
  const negative: Record<string, unknown> = {};
  // the real set carries its own negative/ files; without one the structural sample's are used
  const ownNeg = path.join(dir, 'negative');
  const negDir = existsSync(ownNeg) ? ownNeg : path.join(GOLDEN_ROOT, 'sample', 'negative');
  for (const rel of readdirSync(negDir))
    negative[rel] = JSON.parse(readFileSync(path.join(negDir, rel), 'utf8'));
  return {
    kind,
    dir,
    isSample: meta.isSample ?? kind === 'sample',
    verified: meta.verified === true && kind === 'real',
    doc: readJson('records.json') as GoldenDoc,
    manifest: readJson('manifest.json') as GoldenSet['manifest'],
    assets,
    negative,
  };
}

export const hasRealGolden = (): boolean =>
  existsSync(path.join(GOLDEN_ROOT, 'real', 'dataset.json')) &&
  existsSync(path.join(GOLDEN_ROOT, 'real', 'records.json'));

/** The real set when it exists (and GOLDEN_USE_SAMPLE is not set), otherwise the committed structural sample. */
export function loadGolden(prefer?: 'real' | 'sample'): GoldenSet {
  const useReal = prefer ? prefer === 'real' : hasRealGolden() && !process.env['GOLDEN_USE_SAMPLE'];
  return readSet(useReal ? 'real' : 'sample');
}

/** The import package (ZIP) the wizard would receive from `content-cli export`. */
export function goldenZip(set: GoldenSet, doc: unknown = set.doc): Buffer {
  return makeZip({
    'records.json': JSON.stringify(doc),
    'manifest.json': JSON.stringify(set.manifest),
    ...set.assets,
  });
}
