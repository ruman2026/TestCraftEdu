import { createHash } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, resolve } from 'node:path';
import { KATEX_VERSION } from '@hsc/content-format';
import { CliError, readBatch, SCRATCH_KEY, type Batch } from '../lib/batch';
import {
  IMAGE_EXT,
  MAX_ORIGINAL_BYTES,
  MIN_WIDTH_PX,
  makeWebDerivative,
  rasterSize,
} from '../lib/images';
import { readStructure, type Structure } from '../lib/structure';
import { sanitizeSvg } from '../lib/svg';
import { CLI_VERSION } from '../lib/version';
import { writeZip, type ZipEntry } from '../lib/zip';
import { compareBatch } from './compare';
import { isHumanClearedRed } from '../lib/triage';
import { lintBatch } from './lint';
import { validateBatch } from './validate';

type Rec = Record<string, unknown>;
const BENGALI = /[\u0980-\u09FF]/;
const MD_IMAGE = /!\[([^\]]*)\]\(asset:file:([^)\s]+)\)/g;

export interface Problem {
  code: string;
  where: string;
  text: string;
}

interface ImageUse {
  path: string;
  where: string;
}

const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

/** `./a\b.png` → `a/b.png`; null when it climbs out of the asset folder or is absolute. */
function cleanPath(p: string): string | null {
  const n = p.replace(/\\/g, '/').replace(/^\.\//, '');
  if (
    !n ||
    n.startsWith('/') ||
    /^[a-zA-Z]:/.test(n) ||
    n.split('/').some((s) => s === '..' || s === '')
  )
    return null;
  return n;
}

/** Every image a record or stimulus uses: markdown `asset:file:` refs and `assets[]` entries. Also checks Bengali alt text. */
function collectUses(owner: Rec, where: string, lang: string, problems: Problem[]): ImageUse[] {
  const uses: ImageUse[] = [];
  const needBengali = lang !== 'EN';
  const altOk = (alt: string) => (needBengali ? BENGALI.test(alt) : alt.trim().length > 0);
  const mdPaths = new Set<string>();
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'string') {
      for (const m of v.matchAll(MD_IMAGE)) {
        uses.push({ path: m[2]!, where: `${where}.${path}` });
        mdPaths.add(cleanPath(m[2]!) ?? m[2]!);
        if (!altOk(m[1] ?? ''))
          problems.push({
            code: 'ALT_MISSING',
            where: `${where}.${path}`,
            text: `image ${m[2]} needs ${needBengali ? 'Bengali ' : ''}alt text in the ![...] part`,
          });
      }
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v))
        if (k !== 'assets' && k !== 'triage' && k !== SCRATCH_KEY)
          walk(x, path ? `${path}.${k}` : k);
  };
  walk(owner, '');
  ((owner['assets'] as Rec[] | undefined) ?? []).forEach((a, i) => {
    const raw =
      typeof a['file'] === 'string'
        ? a['file']
        : typeof a['ref'] === 'string' && a['ref'].startsWith('file:')
          ? a['ref'].slice(5)
          : null;
    if (!raw) return; // sha256: refs are already in the media library
    uses.push({ path: raw, where: `${where}.assets[${i}]` });
    // an asset entry that no markdown image uses needs its own Bengali description
    if (!mdPaths.has(cleanPath(raw) ?? raw) && !altOk(String(a['altBn'] ?? '')))
      problems.push({
        code: 'ALT_MISSING',
        where: `${where}.assets[${i}].altBn`,
        text: `image ${raw} needs ${needBengali ? 'Bengali ' : ''}alt text (altBn)`,
      });
  });
  return uses;
}

interface Packed {
  original: ZipEntry;
  web: ZipEntry;
  originalPath: string;
  webPath: string;
  originalSha: string;
  webSha: string;
  width: number | null;
  height: number | null;
  webWidth: number | null;
  webHeight: number | null;
}

export interface ExportResult {
  zip: Buffer;
  manifest: Record<string, unknown>;
  counts: {
    records: number;
    mcq: number;
    cq: number;
    stimuli: number;
    images: number;
    green: number;
    yellow: number;
  };
  warnings: string[];
}

export class ExportRefused extends CliError {
  constructor(readonly problems: Problem[]) {
    super(
      `export refused (${problems.length} problem${problems.length === 1 ? '' : 's'}):\n` +
        problems
          .slice(0, 60)
          .map((p) => `  ${p.code} ${p.where}: ${p.text}`)
          .join('\n') +
        (problems.length > 60 ? `\n  … and ${problems.length - 60} more` : ''),
      1,
    );
  }
}

export interface ExportOptions {
  assetDir: string;
  structure?: Structure | null;
}

/**
 * Builds import.zip. Works on a copy: the batch file is never changed by `export`.
 * Refuses (listing everything at once) when a Red remains, a keyless record is unconfirmed, validation has errors,
 * an AI Tier 2 explanation has not been read by a named person, or a diagram fails the F.7 checks.
 */
export async function buildExport(input: Batch, o: ExportOptions): Promise<ExportResult> {
  const batch = structuredClone(input);
  const problems: Problem[] = [];
  const warnings: string[] = [];

  // Recompute every deterministic status so a hand-edited or stale file cannot slip a defect through.
  const v = validateBatch(batch, { structure: o.structure, assetDir: o.assetDir });
  for (const f of v.fileMessages) problems.push({ code: f.code, where: 'file', text: f.text });
  for (const r of v.records)
    for (const m of r.messages)
      if (m.level === 'ERROR')
        problems.push({ code: m.code, where: `${r.importKey}.${m.field}`, text: m.text });
  for (const s of v.stimuli)
    for (const m of s.messages)
      if (m.level === 'ERROR')
        problems.push({
          code: m.code,
          where: `stimulus ${s.stimulusKey}.${m.field}`,
          text: m.text,
        });
  lintBatch(batch);
  compareBatch(batch);

  let green = 0;
  let yellow = 0;
  let yellowUnchecked = 0;
  let unsolved = 0;
  let waivedRed = 0;
  for (const rec of batch.records as Rec[]) {
    const key = String(rec['importKey']);
    const t = rec['triage'] as
      { status?: string; codes?: string[]; humanCheckedBy?: string | null } | undefined;
    const ans = rec['answer'] as { keySource?: string } | undefined;
    if (t?.status === 'RED' && isHumanClearedRed(t)) waivedRed++;
    else if (t?.status === 'RED')
      problems.push({
        code: 'TRIAGE_RED',
        where: key,
        text: `still Red (${(t.codes ?? []).join(', ')}); resolve it first`,
      });
    if (ans?.keySource === 'NONE' && !t?.humanCheckedBy)
      problems.push({
        code: 'UNCONFIRMED_AI_KEY',
        where: key,
        text: 'no book key and nobody has confirmed the answer (apply-review: keySource TEAM + checked_by)',
      });
    const ex = rec['explanation'] as { tier?: number; origin?: string } | undefined;
    if (ex?.tier === 2 && ex.origin === 'AI_DRAFTED' && !t?.humanCheckedBy)
      problems.push({
        code: 'AI_EXPLANATION_UNREVIEWED',
        where: key,
        text: 'an AI Tier 2 explanation must be read by a named person (F.8)',
      });
    if (t?.status === 'GREEN') green++;
    if (t?.status === 'YELLOW') {
      yellow++;
      if (!t.humanCheckedBy) yellowUnchecked++;
    }
    if (t?.status === 'NOT_RUN') unsolved++;
  }
  if (yellowUnchecked)
    warnings.push(
      `${yellowUnchecked} Yellow record(s) have no humanCheckedBy (F.8 asks a person to confirm Yellow in the review sheet)`,
    );
  if (waivedRed)
    warnings.push(
      `${waivedRed} Red record(s) exported on a named reviewer's confirmation (UNBALANCED_EQUATION only)`,
    );
  if (unsolved) warnings.push(`${unsolved} record(s) were never solved/compared`);

  // images
  const uses = new Map<string, string[]>(); // cleaned path → where
  const pathIssue = (u: ImageUse) =>
    problems.push({
      code: 'ASSET_PATH_UNSAFE',
      where: u.where,
      text: `${u.path} must be a relative path inside the asset folder`,
    });
  const note = (u: ImageUse) => {
    const p = cleanPath(u.path);
    if (!p) return pathIssue(u);
    uses.set(p, [...(uses.get(p) ?? []), u.where]);
  };
  for (const rec of batch.records as Rec[])
    collectUses(rec, String(rec['importKey']), String(rec['language'] ?? 'BN'), problems).forEach(
      note,
    );
  for (const s of (batch.stimuli ?? []) as Rec[])
    collectUses(s, `stimulus ${String(s['stimulusKey'])}`, 'BN', problems).forEach(note);

  const packed = new Map<string, Packed>();
  const usedNames = new Map<string, string>(); // base name → source path (collision detection)
  for (const [path, where] of uses) {
    const ext = extname(path).slice(1).toLowerCase();
    if (!IMAGE_EXT.has(ext)) {
      problems.push({
        code: 'IMAGE_TYPE',
        where: where[0]!,
        text: `${path}: only png, jpg, webp and svg are accepted`,
      });
      continue;
    }
    let buf: Buffer;
    try {
      const full = resolve(o.assetDir, path);
      if ((await stat(full)).size > MAX_ORIGINAL_BYTES) {
        problems.push({
          code: 'ASSET_TOO_LARGE',
          where: where[0]!,
          text: `${path} is bigger than 2 MB`,
        });
        continue;
      }
      buf = await readFile(full);
    } catch {
      continue; // missing file: already reported by validate (ASSET_MISSING)
    }
    const originalSha = sha256(buf);
    let base = basename(path);
    const taken = usedNames.get(base);
    if (taken && taken !== path)
      base = `${basename(path, extname(path))}-${originalSha.slice(0, 8)}${extname(path)}`;
    usedNames.set(base, path);
    const stem = basename(base, extname(base));
    try {
      if (ext === 'svg') {
        const svg = Buffer.from(sanitizeSvg(buf.toString('utf8')), 'utf8');
        packed.set(path, {
          original: { name: `assets/original/${base}`, data: buf },
          web: { name: `assets/web/${stem}.svg`, data: svg },
          originalPath: `assets/original/${base}`,
          webPath: `assets/web/${stem}.svg`,
          originalSha,
          webSha: sha256(svg),
          width: null,
          height: null,
          webWidth: null,
          webHeight: null,
        });
      } else {
        const { width, height } = await rasterSize(buf);
        if (width < MIN_WIDTH_PX) {
          problems.push({
            code: 'IMAGE_TOO_NARROW',
            where: where[0]!,
            text: `${path} is ${width} px wide; at least ${MIN_WIDTH_PX} px is needed`,
          });
          continue;
        }
        const web = await makeWebDerivative(buf);
        // the derivative must still be within the server's per-file limit
        packed.set(path, {
          original: { name: `assets/original/${base}`, data: buf },
          web: { name: `assets/web/${stem}.webp`, data: web.data },
          originalPath: `assets/original/${base}`,
          webPath: `assets/web/${stem}.webp`,
          originalSha,
          webSha: sha256(web.data),
          width,
          height,
          webWidth: web.width,
          webHeight: web.height,
        });
      }
    } catch (e) {
      problems.push({
        code: 'IMAGE_UNREADABLE',
        where: where[0]!,
        text: `${path}: ${e instanceof Error ? e.message : 'cannot process'}`,
      });
    }
  }
  if (problems.length) throw new ExportRefused(problems);

  // records.json: rewrite image references to the web derivative; keep top-level `cli` and per-record `triage`, strip only `_cli`
  const webOf = (p: string) => packed.get(cleanPath(p) ?? p);
  const rewriteText = (s: string) =>
    s.replace(/asset:file:([^)\s]+)/g, (whole, p: string) => {
      const pk = webOf(p);
      return pk ? `asset:file:${pk.webPath}` : whole;
    });
  const rewrite = (v: unknown): unknown => {
    if (typeof v === 'string') return rewriteText(v);
    if (Array.isArray(v)) return v.map(rewrite);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, k === 'assets' ? x : rewrite(x)]),
      );
    return v;
  };
  const rewriteAssets = (a: unknown): unknown =>
    Array.isArray(a)
      ? a.map((x: Rec) => {
          const raw =
            typeof x['file'] === 'string'
              ? x['file']
              : typeof x['ref'] === 'string' && x['ref'].startsWith('file:')
                ? x['ref'].slice(5)
                : null;
          const pk = raw ? webOf(raw) : undefined;
          if (!pk) return x;
          return { ...x, ref: `file:${pk.webPath}`, file: pk.originalPath, webFile: pk.webPath };
        })
      : a;
  const finish = (o2: Rec): Rec => {
    const out = rewrite(o2) as Rec;
    if (o2['assets']) out['assets'] = rewriteAssets(o2['assets']);
    delete out[SCRATCH_KEY];
    return out;
  };
  const cli = {
    ...((batch.cli as Rec | undefined) ?? {}),
    version: CLI_VERSION,
    katexVersion: KATEX_VERSION,
  };
  const doc = {
    ...batch,
    cli,
    ...(batch.stimuli ? { stimuli: (batch.stimuli as Rec[]).map(finish) } : {}),
    records: (batch.records as Rec[]).map(finish),
  };
  const recordsJson = Buffer.from(JSON.stringify(doc, null, 2) + '\n', 'utf8');

  const files: Array<Record<string, unknown>> = [];
  const entries: ZipEntry[] = [{ name: 'records.json', data: recordsJson }];
  for (const p of packed.values()) {
    entries.push(p.original, p.web);
    files.push({
      path: p.originalPath,
      sha256: p.originalSha,
      bytes: p.original.data.length,
      width: p.width,
      height: p.height,
      derivedFrom: null,
    });
    files.push({
      path: p.webPath,
      sha256: p.webSha,
      bytes: p.web.data.length,
      width: p.webWidth,
      height: p.webHeight,
      derivedFrom: p.originalPath,
    });
  }
  const recs = batch.records as Rec[];
  const counts = {
    records: recs.length,
    mcq: recs.filter((r) => r['type'] === 'MCQ').length,
    cq: recs.filter((r) => r['type'] === 'CQ').length,
    stimuli: batch.stimuli?.length ?? 0,
    images: packed.size,
    green,
    yellow,
  };
  const manifest = {
    cliVersion: CLI_VERSION,
    katexVersion: KATEX_VERSION,
    promptVersion: (cli as Rec)['promptVersion'] ?? null,
    modelLabels: (cli as Rec)['modelLabels'] ?? [],
    samplingSeed: (cli as Rec)['samplingSeed'] ?? null,
    counts,
    recordsSha256: sha256(recordsJson),
    files,
  };
  entries.push({
    name: 'manifest.json',
    data: Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8'),
  });
  return { zip: writeZip(entries), manifest, counts, warnings };
}

export async function exportCommand(
  file: string,
  o: { out?: string; structure?: string; assets?: string },
): Promise<void> {
  const batch = await readBatch(file);
  const structure = o.structure ? await readStructure(o.structure) : null;
  const r = await buildExport(batch, { assetDir: o.assets ?? dirname(resolve(file)), structure });
  const out = o.out ?? 'import.zip';
  await writeFile(out, r.zip);
  for (const w of r.warnings) console.log(`warning: ${w}`);
  console.log(
    `wrote ${out}: ${r.counts.records} records (${r.counts.mcq} MCQ, ${r.counts.cq} CQ), ${r.counts.stimuli} stimuli, ${r.counts.images} images; Green ${r.counts.green}, Yellow ${r.counts.yellow}`,
  );
}
