import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';

/**
 * A "batch" is the CLI's working file: the import JSON (docs/QUESTION_DATA_FORMAT.md) plus an optional
 * `cli` block that carries per-record solve/compare/triage state between commands. The server import
 * schema is `additionalProperties: false`, so `export` strips `cli` before writing records.json.
 */
const record = z.looseObject({ importKey: z.string().min(1), type: z.enum(['MCQ', 'CQ']) });

export const batchSchema = z.looseObject({
  schemaVersion: z.literal('1.0'),
  batchLabel: z.string().nullable().optional(),
  mode: z.enum(['CREATE_ONLY', 'UPSERT']).optional(),
  stimuli: z.array(z.looseObject({ stimulusKey: z.string().min(1) })).optional(),
  records: z.array(record).min(1).max(5000),
  cli: z.looseObject({}).optional(),
});
export type Batch = z.infer<typeof batchSchema>;

export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode = 1,
  ) {
    super(message);
    this.name = 'CliError';
  }
}

export async function readBatch(path: string): Promise<Batch> {
  let raw: string;
  try {
    raw = await readFile(path, 'utf8');
  } catch {
    throw new CliError(`Cannot read ${path}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new CliError(`${path} is not valid JSON`);
  }
  const parsed = batchSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new CliError(
      `${path}: ${first?.path.join('.') || '(root)'}: ${first?.message ?? 'invalid'}`,
    );
  }
  return parsed.data;
}

export async function writeBatch(path: string, batch: Batch): Promise<void> {
  await writeFile(path, JSON.stringify(batch, null, 2) + '\n', 'utf8');
}

/** Internal per-record working state (never written to records.json). */
export const SCRATCH_KEY = '_cli';

export function scratch(rec: Record<string, unknown>): Record<string, unknown> {
  const s = (rec[SCRATCH_KEY] as Record<string, unknown> | undefined) ?? {};
  rec[SCRATCH_KEY] = s;
  return s;
}

/** Copy of the batch without scratch state, as the server schema sees it. */
export function withoutScratch(batch: Batch): Batch {
  return {
    ...batch,
    records: batch.records.map((r) => {
      const copy = { ...(r as Record<string, unknown>) };
      delete copy[SCRATCH_KEY];
      return copy as (typeof batch.records)[number];
    }),
  };
}
