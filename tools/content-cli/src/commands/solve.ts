import { z } from 'zod';
import { KATEX_VERSION } from '@hsc/content-format';
import { CliError, readBatch, scratch, writeBatch, type Batch } from '../lib/batch';
import { isChemistry } from '../lib/classify';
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
const conf = z.enum(['HIGH', 'MEDIUM', 'LOW']);
const num = z.number().nullable().optional();
export const mcqReply = z.object({
  answer: z.number().int(),
  confidence: conf,
  solution: z.string().default(''),
  numericResult: num,
});
export const cqReply = z.object({
  answer: z.string(),
  keyFacts: z.array(z.string()).default([]),
  numericResult: num,
  confidence: conf,
});
export type McqSolve = z.infer<typeof mcqReply> & { model: string };
export type CqSolve = z.infer<typeof cqReply> & { label: string; model: string };
export interface SolveState {
  promptVersion: string;
  mcq?: McqSolve;
  double?: McqSolve;
  cq?: CqSolve[];
  errors?: string[];
}

const stimulusBody = (batch: Batch, rec: Rec): string | null => {
  const key = (rec['stimulus'] as Rec | null | undefined)?.['stimulusKey'];
  const s = batch.stimuli?.find((x) => x['stimulusKey'] === key) as Rec | undefined;
  return typeof s?.['body'] === 'string' ? s['body'] : null;
};

/**
 * Builds what the model may see. An explicit allow-list: stem, passage, options (MCQ) or stem + one sub-question
 * prompt (CQ). Never `answer`, `explanation`, `triage`, `correctOption`, `keySource` or any sub-question answer.
 */
export function mcqUserPrompt(batch: Batch, rec: Rec): string {
  const opts = ((rec['options'] as Rec[]) ?? [])
    .map((o, i) => `${i + 1}. ${String(o['text'])}`)
    .join('\n');
  const passage = stimulusBody(batch, rec);
  return [
    passage ? `Passage:\n${passage}\n` : '',
    `Question:\n${String(rec['stem'])}\n`,
    `Options:\n${opts}`,
  ]
    .filter(Boolean)
    .join('\n');
}
export function cqUserPrompt(rec: Rec, sub: Rec): string {
  return `Stimulus:\n${String(rec['stem'])}\n\nQuestion (${String(sub['label'])}, ${String(sub['marks'])} marks):\n${String(sub['prompt'])}`;
}

export interface SolveRunOptions {
  concurrency?: number;
  delayMs?: number;
  force?: boolean;
  /** Double-solve only these (calculation / chemistry) when a double solver is given. */
  sleep?: Sleep;
  log?: (s: string) => void;
}

async function askMcq(solver: Solver, system: string, user: string, n: number): Promise<McqSolve> {
  const r = mcqReply.parse(extractJson(await solver.complete({ system, user })));
  if (r.answer < 1 || r.answer > n) throw new CliError(`AI chose option ${r.answer} of ${n}`);
  return { ...r, model: solver.label };
}

export async function solveBatch(
  batch: Batch,
  solvers: { primary: Solver; double?: Solver },
  o: SolveRunOptions = {},
): Promise<{ solved: number; skipped: number; failed: number }> {
  const mcq = loadPrompt('solve-mcq.md');
  const cq = loadPrompt('solve-cq.md');
  type Task = { rec: Rec; run: () => Promise<void> };
  const tasks: Task[] = [];
  let skipped = 0;
  for (const rec of batch.records as Rec[]) {
    const prev = scratch(rec)['solve'] as SolveState | undefined;
    const pv = rec['type'] === 'MCQ' ? mcq.id : cq.id;
    if (!o.force && prev && prev.promptVersion === pv && !prev.errors?.length) {
      skipped++;
      continue;
    }
    const state: SolveState = { promptVersion: pv };
    scratch(rec)['solve'] = state;
    const fail = (e: unknown) =>
      (state.errors ??= []).push(e instanceof Error ? e.message : String(e));
    if (rec['type'] === 'MCQ') {
      tasks.push({
        rec,
        run: async () => {
          const n = ((rec['options'] as unknown[]) ?? []).length;
          const user = mcqUserPrompt(batch, rec);
          try {
            state.mcq = await askMcq(solvers.primary, mcq.text, user, n);
          } catch (e) {
            return void fail(e);
          }
          // F.3: second independent solve for calculation and chemistry questions only
          if (solvers.double && (isChemistry(rec) || state.mcq.numericResult != null)) {
            try {
              state.double = await askMcq(solvers.double, mcq.text, user, n);
            } catch (e) {
              fail(e);
            }
          }
        },
      });
    } else {
      const subs = (rec['subQuestions'] as Rec[]) ?? [];
      state.cq = [];
      for (const sub of subs)
        tasks.push({
          rec,
          run: async () => {
            try {
              const r = cqReply.parse(
                extractJson(
                  await solvers.primary.complete({ system: cq.text, user: cqUserPrompt(rec, sub) }),
                ),
              );
              state.cq!.push({ ...r, label: String(sub['label']), model: solvers.primary.label });
            } catch (e) {
              fail(e);
            }
          },
        });
    }
  }
  await runPool(
    tasks,
    { concurrency: o.concurrency, delayMs: o.delayMs, sleep: o.sleep },
    async (t, i) => {
      await t.run();
      o.log?.(`solved ${i + 1}/${tasks.length}`);
    },
  );
  let failed = 0;
  for (const rec of batch.records as Rec[]) {
    const st = scratch(rec)['solve'] as SolveState | undefined;
    if (st?.cq)
      st.cq.sort(
        (a, b) =>
          ['KA', 'KHA', 'GA', 'GHA'].indexOf(a.label) - ['KA', 'KHA', 'GA', 'GHA'].indexOf(b.label),
      );
    if (st?.errors?.length) failed++;
  }
  const labels = new Set<string>(
    ((batch.cli as Rec | undefined)?.['modelLabels'] as string[] | undefined) ?? [],
  );
  labels.add(solvers.primary.label);
  if (solvers.double) labels.add(solvers.double.label);
  batch.cli = {
    ...(batch.cli ?? {}),
    version: CLI_VERSION,
    katexVersion: KATEX_VERSION,
    promptVersion: `${mcq.id},${cq.id}`,
    modelLabels: [...labels],
  };
  return { solved: batch.records.length - skipped - failed, skipped, failed };
}

export interface SolveCommandOptions extends Omit<SolveRunOptions, 'concurrency' | 'delayMs'> {
  out?: string;
  provider?: Provider;
  double?: boolean;
  doubleProvider?: Provider;
  // commander delivers strings
  concurrency?: number | string;
  delayMs?: number | string;
}

export async function solveCommand(file: string, o: SolveCommandOptions): Promise<void> {
  const batch = await readBatch(file);
  const primary = solverFromEnv('primary', o.provider ?? 'openai-compat', process.env);
  const double = o.double
    ? solverFromEnv('double', o.doubleProvider ?? o.provider ?? 'openai-compat', process.env)
    : undefined;
  let r: Awaited<ReturnType<typeof solveBatch>>;
  try {
    r = await solveBatch(
      batch,
      { primary, double },
      {
        concurrency: Number(o.concurrency ?? 1),
        delayMs: Number(o.delayMs ?? 0),
        force: o.force,
        log: (s) => console.log(s),
      },
    );
  } finally {
    await writeBatch(o.out ?? file, batch);
  }
  console.log(`solved ${r.solved}, skipped ${r.skipped} (already solved), failed ${r.failed}`);
  if (r.failed) throw new CliError('some records failed; re-run `solve` to retry only those', 1);
}
