import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { KATEX_VERSION, normalizeForHash } from '@hsc/content-format';
import { CliError, readBatch, scratch, writeBatch, type Batch } from '../lib/batch';
import { loadPrompt } from '../lib/prompts';
import {
  extractJson,
  runPool,
  solverFromEnv,
  type Provider,
  type Sleep,
  type Solver,
} from '../lib/solver';
import { CLI_VERSION } from '../lib/version';

type Rec = Record<string, unknown>;

export const explainReply = z.object({
  concept: z.string().nullish(),
  reasoning: z.string().nullish(),
  misconception: z.string().nullish(),
  optionNotes: z.array(z.string().nullable()).default([]),
  sourceRef: z.string().nullish(),
});

const squash = (s: string) => normalizeForHash(s).replace(/[\s\p{P}]+/gu, '');

/**
 * F.10 guard: a `sourceRef` is kept only if it was copied from the material the model was given
 * (the record's source text, or a reference the record already carried). Anything else is stripped.
 */
export function guardSourceRef(
  aiRef: string | null | undefined,
  input: { sourceText?: string | null; existingRef?: string | null },
): { sourceRef: string | null; stripped: string | null } {
  const ref = aiRef?.trim();
  if (!ref) return { sourceRef: null, stripped: null };
  const hay = squash(`${input.sourceText ?? ''} ${input.existingRef ?? ''}`);
  const needle = squash(ref);
  if (needle && hay.includes(needle)) return { sourceRef: ref, stripped: null };
  return { sourceRef: null, stripped: ref };
}

const hasHumanExplanation = (rec: Rec): boolean => {
  const ex = rec['explanation'] as Rec | undefined;
  if (!ex) return false;
  if (
    String(ex['origin'] ?? 'HUMAN') !== 'HUMAN' &&
    String(ex['origin']) !== 'AI_DRAFTED_HUMAN_EDITED'
  )
    return false;
  return ['concept', 'reasoning', 'misconception'].some(
    (k) => typeof ex[k] === 'string' && (ex[k] as string).trim(),
  );
};

export interface ExplainOptions {
  tier?: 1 | 2;
  /** importKey → source text (textbook excerpt) the model may use and copy a `sourceRef` from. */
  sources?: Record<string, string>;
  styleGuide?: { text: string; version: string };
  concurrency?: number;
  delayMs?: number;
  force?: boolean;
  sleep?: Sleep;
  log?: (s: string) => void;
}

export interface ExplainResult {
  drafted: number;
  skippedHuman: number;
  skippedNoKey: number;
  skippedDone: number;
  failed: number;
  strippedRefs: number;
}

export function explainUserPrompt(rec: Rec, batch: Batch, sourceText: string | null): string {
  const opts = ((rec['options'] as Rec[]) ?? [])
    .map((o, i) => `${i + 1}. ${String(o['text'])}`)
    .join('\n');
  const key = (rec['stimulus'] as Rec | null | undefined)?.['stimulusKey'];
  const st = batch.stimuli?.find((s) => s['stimulusKey'] === key) as Rec | undefined;
  const correct = (rec['answer'] as { correctOption: number }).correctOption;
  return [
    typeof st?.['body'] === 'string' ? `Passage:\n${st['body']}\n` : '',
    `Question:\n${String(rec['stem'])}\n`,
    `Options:\n${opts}\n`,
    `Correct option (confirmed): ${correct}`,
    sourceText
      ? `\nSource text (the only place a sourceRef may come from):\n${sourceText}`
      : '\nNo source text was supplied: sourceRef must be null.',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Drafts explanations for MCQs that have none. Records without a confirmed key are skipped (nothing to explain yet). */
export async function explainBatch(
  batch: Batch,
  solver: Solver,
  o: ExplainOptions = {},
): Promise<ExplainResult> {
  const prompt = loadPrompt('explain-mcq.md');
  const tier = o.tier ?? 2;
  const res: ExplainResult = {
    drafted: 0,
    skippedHuman: 0,
    skippedNoKey: 0,
    skippedDone: 0,
    failed: 0,
    strippedRefs: 0,
  };
  const todo: Rec[] = [];
  for (const rec of batch.records as Rec[]) {
    if (rec['type'] !== 'MCQ') continue;
    if (hasHumanExplanation(rec)) res.skippedHuman++;
    else if ((rec['answer'] as { keySource: string }).keySource === 'NONE') res.skippedNoKey++;
    else if (
      !o.force &&
      (scratch(rec)['explain'] as { promptVersion?: string } | undefined)?.promptVersion ===
        prompt.id &&
      rec['explanation']
    )
      res.skippedDone++;
    else todo.push(rec);
  }
  const system = o.styleGuide
    ? `${prompt.text}\n\nStyle guide (version ${o.styleGuide.version}):\n${o.styleGuide.text}`
    : prompt.text;
  await runPool(
    todo,
    { concurrency: o.concurrency, delayMs: o.delayMs, sleep: o.sleep },
    async (rec, i) => {
      const key = String(rec['importKey']);
      const sourceText = o.sources?.[key] ?? null;
      const prev = rec['explanation'] as Rec | undefined;
      try {
        const r = explainReply.parse(
          extractJson(
            await solver.complete({ system, user: explainUserPrompt(rec, batch, sourceText) }),
          ),
        );
        const n = ((rec['options'] as unknown[]) ?? []).length;
        const notes = Array.from({ length: n }, (_, k) => r.optionNotes[k]?.trim() || null);
        const g = guardSourceRef(r.sourceRef, {
          sourceText,
          existingRef: typeof prev?.['sourceRef'] === 'string' ? prev['sourceRef'] : null,
        });
        if (g.stripped) res.strippedRefs++;
        const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : undefined);
        rec['explanation'] = {
          tier,
          origin: 'AI_DRAFTED',
          generator: solver.label,
          styleGuideVersion: o.styleGuide?.version ?? null,
          ...(clean(r.concept) ? { concept: clean(r.concept) } : {}),
          ...(clean(r.reasoning) ? { reasoning: clean(r.reasoning) } : {}),
          ...(tier === 2 && clean(r.misconception)
            ? { misconception: clean(r.misconception) }
            : {}),
          ...(tier === 2 ? { optionNotes: notes } : {}),
          // an existing human reference is kept when the AI gave none
          sourceRef:
            g.sourceRef ?? (typeof prev?.['sourceRef'] === 'string' ? prev['sourceRef'] : null),
        };
        scratch(rec)['explain'] = {
          promptVersion: prompt.id,
          model: solver.label,
          ...(g.stripped ? { strippedSourceRef: g.stripped } : {}),
        };
        res.drafted++;
      } catch (e) {
        res.failed++;
        scratch(rec)['explain'] = {
          promptVersion: prompt.id,
          error: e instanceof Error ? e.message : String(e),
        };
      }
      o.log?.(`explained ${i + 1}/${todo.length}`);
    },
  );
  const cli = (batch.cli ?? {}) as Rec;
  const labels = new Set<string>((cli['modelLabels'] as string[] | undefined) ?? []);
  labels.add(solver.label);
  const versions = new Set(
    String(cli['promptVersion'] ?? '')
      .split(',')
      .filter(Boolean),
  );
  versions.add(prompt.id);
  batch.cli = {
    ...cli,
    version: CLI_VERSION,
    katexVersion: KATEX_VERSION,
    promptVersion: [...versions].join(','),
    modelLabels: [...labels],
  };
  return res;
}

export interface ExplainCommandOptions {
  out?: string;
  provider?: Provider;
  tier?: number | string;
  source?: string;
  styleGuide?: string;
  concurrency?: number | string;
  delayMs?: number | string;
  force?: boolean;
}

export async function explainCommand(file: string, o: ExplainCommandOptions): Promise<void> {
  const batch = await readBatch(file);
  const solver = solverFromEnv('primary', o.provider ?? 'openai-compat', process.env);
  const tier = Number(o.tier ?? 2);
  if (tier !== 1 && tier !== 2) throw new CliError('--tier must be 1 or 2');
  let sources: Record<string, string> | undefined;
  if (o.source) {
    try {
      sources = z
        .record(z.string(), z.string())
        .parse(JSON.parse(await readFile(o.source, 'utf8')));
    } catch {
      throw new CliError(`${o.source} must be a JSON object of importKey → source text`);
    }
  }
  let styleGuide: ExplainOptions['styleGuide'];
  if (o.styleGuide) {
    const text = await readFile(o.styleGuide, 'utf8').catch(() => {
      throw new CliError(`Cannot read ${o.styleGuide}`);
    });
    styleGuide = { text, version: createHash('sha256').update(text).digest('hex').slice(0, 8) };
  }
  let r: ExplainResult;
  try {
    r = await explainBatch(batch, solver, {
      tier,
      sources,
      styleGuide,
      concurrency: Number(o.concurrency ?? 1),
      delayMs: Number(o.delayMs ?? 0),
      force: o.force,
      log: (s) => console.log(s),
    });
  } finally {
    await writeBatch(o.out ?? file, batch);
  }
  console.log(
    `drafted ${r.drafted}; skipped: ${r.skippedHuman} human-written, ${r.skippedNoKey} without a confirmed key, ${r.skippedDone} already drafted; failed ${r.failed}; invented sourceRef stripped ${r.strippedRefs}`,
  );
  console.log(
    'AI drafts are origin AI_DRAFTED: a named person must read them (apply-review) before export.',
  );
  if (r.failed) throw new CliError('some records failed; re-run `explain` to retry only those', 1);
}
