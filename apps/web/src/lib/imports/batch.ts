import { createHash } from 'node:crypto';
import {
  renderImportRecord,
  validateImportDocument,
  type ImportDocumentResult,
  type ImportMessage,
} from '@hsc/content-format';
import { highestRole, uuidv7, writeAudit, type Prisma, type PrismaClient } from '@hsc/db';
import { createLogger, errorFields, IMPORT_MAX_QUEUED_VALIDATIONS } from '@hsc/runtime';
import type { Tx } from '@/lib/academic/nodes';
import { authorize, type AuthUser } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { loadAuthUser } from '@/lib/auth/user-context';
import type { ImportMode } from '@/dto/admin/imports';
import { getAssetStore, libraryKey, type AssetStore, type StagedAsset } from './asset-store';
import { executeRecord, RecordFailure } from './execute';
import { buildAssetIndex, newPlanState, planRecord, RefCache, type PlanContext } from './plan';
import { emptyCounts, hasError, type BatchCounts, type Decision, type RowAction } from './types';

// Import batch lifecycle (PRD E.8): upload → validate (dry run) → preview → commit → report. Everything here
// authorizes first. The uploaded file lives in ImportPayload and is NEVER selected by list/report queries.

export const IMPORT_MAX_BYTES = 20 * 1024 * 1024;
const TX = { timeout: 60_000, maxWait: 10_000 } as const;
const ROW_CHUNK = 200;

export type ImportError =
  | 'too_large'
  | 'not_json'
  | 'too_many_waiting'
  | 'not_found'
  | 'wrong_status'
  | 'not_held'
  | 'reason_required'
  | 'has_undecided_errors';
export type IResult<T> = ({ ok: true } & T) | { ok: false; error: ImportError };
const fail = (error: ImportError) => ({ ok: false as const, error });

function assertRun(user: AuthUser): void {
  if (!authorize(user, 'import.run').ok) throw new DomainError('FORBIDDEN');
}

const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** counts.fileMessages: file-level and passage messages that belong to no row. */
export interface BatchCountsWithMessages extends BatchCounts {
  fileMessages?: ImportMessage[];
}

// ───────── upload ─────────

export async function createBatch(
  prisma: PrismaClient,
  user: AuthUser,
  input: {
    fileName: string;
    bytes: Buffer;
    mode?: ImportMode;
    /** sha256 of the uploaded file itself (a ZIP is hashed as a whole); defaults to the records bytes. */
    fileSha256?: string;
    assets?: readonly StagedAsset[];
    /** Set by the upload route, which stages files under this id before the batch exists. */
    batchId?: string;
  },
): Promise<IResult<{ batchId: string; alreadyImportedAt: Date | null }>> {
  assertRun(user);
  if (input.bytes.length > IMPORT_MAX_BYTES) return fail('too_large');
  let doc: unknown;
  try {
    doc = JSON.parse(input.bytes.toString('utf8'));
  } catch {
    return fail('not_json');
  }
  const header = (typeof doc === 'object' && doc !== null ? doc : {}) as Record<string, unknown>;
  const fileSha = input.fileSha256 ?? sha256(input.bytes);
  // An original that the content itself shows is a media file, not only an archive copy.
  const shown = new Set(
    [...input.bytes.toString('utf8').matchAll(/asset:sha256:([0-9a-f]{64})/g)].map((m) => m[1]),
  );
  const assets = (input.assets ?? []).map((a) =>
    shown.has(a.sha256) ? { ...a, original: false } : a,
  );
  const batchId = input.batchId ?? uuidv7();
  return prisma.$transaction(async (tx) => {
    // Admission control (PRD E.8, M.7): pg-boss only warns, so the app refuses. Serialized by an advisory lock.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('import-admission'))`;
    const waiting = await tx.importBatch.count({ where: { status: 'VALIDATING' } });
    if (waiting >= IMPORT_MAX_QUEUED_VALIDATIONS) return fail('too_many_waiting');
    const prior = await tx.importBatch.findFirst({
      where: { fileSha256: fileSha, status: { in: ['COMMITTED', 'PARTIAL'] } },
      orderBy: { committedAt: 'desc' },
      select: { committedAt: true },
    });
    await tx.importBatch.create({
      data: {
        id: batchId,
        fileName: input.fileName.slice(0, 200),
        fileSha256: fileSha,
        schemaVersion:
          typeof header['schemaVersion'] === 'string' ? header['schemaVersion'] : 'unknown',
        label: typeof header['batchLabel'] === 'string' ? header['batchLabel'].slice(0, 200) : null,
        mode: input.mode ?? (header['mode'] === 'UPSERT' ? 'UPSERT' : 'CREATE_ONLY'),
        status: 'VALIDATING',
        counts: emptyCounts() as unknown as Prisma.InputJsonValue,
        createdById: user.id,
      },
    });
    await tx.importPayload.create({
      data: {
        batchId,
        json: new Uint8Array(input.bytes),
        assets: assets as unknown as Prisma.InputJsonValue,
      },
    });
    await writeAudit(tx, {
      actorId: user.id,
      actorRole: highestRole(user.roles),
      ipHash: null,
      action: 'import.upload',
      entityType: 'ImportBatch',
      entityId: batchId,
      after: { fileName: input.fileName, fileSha256: fileSha, bytes: input.bytes.length },
    });
    return { ok: true as const, batchId, alreadyImportedAt: prior?.committedAt ?? null };
  }, TX);
}

// ───────── shared helpers ─────────

async function loadRunner(prisma: PrismaClient, batchId: string) {
  const batch = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { id: true, status: true, mode: true, createdById: true, fileName: true },
  });
  if (!batch) return null;
  const user = await loadAuthUser(prisma, batch.createdById);
  return { batch, user };
}

async function loadDocument(prisma: PrismaClient, batchId: string): Promise<unknown | null> {
  const p = await prisma.importPayload.findUnique({ where: { batchId }, select: { json: true } });
  if (!p) return null;
  return JSON.parse(Buffer.from(p.json).toString('utf8'));
}

async function loadStaged(prisma: PrismaClient, batchId: string): Promise<StagedAsset[]> {
  const p = await prisma.importPayload.findUnique({ where: { batchId }, select: { assets: true } });
  return (p?.assets ?? []) as unknown as StagedAsset[];
}

/**
 * Commit time: the package files become media-library rows, then each file is copied from staging to its
 * permanent key. Rows come FIRST, so the library never holds a file the database does not know. Idempotent
 * (sha256 is unique; a retry copies whatever is still missing). False when a file is no longer anywhere.
 */
async function ensureStagedAssets(
  prisma: PrismaClient,
  store: AssetStore,
  createdById: string,
  staged: readonly StagedAsset[],
): Promise<boolean> {
  if (staged.length === 0) return true;
  const bySha = new Map(staged.map((s) => [s.sha256, s]));
  await prisma.mediaAsset.createMany({
    data: [...bySha.values()].map((s) => ({
      id: uuidv7(),
      r2Key: libraryKey(s),
      sha256: s.sha256,
      mimeType: s.mimeType,
      widthPx: s.widthPx,
      heightPx: s.heightPx,
      bytes: s.bytes,
      createdById,
    })),
    skipDuplicates: true,
  });
  const rows = await prisma.mediaAsset.findMany({
    where: { sha256: { in: [...bySha.keys()] } },
    select: { sha256: true, r2Key: true },
  });
  for (const row of rows) {
    const source = bySha.get(row.sha256);
    if (!source || (await store.has(row.r2Key))) continue;
    if (!(await store.copy(source.key, row.r2Key))) return false;
  }
  return true;
}

async function validateWithAssets(
  prisma: PrismaClient,
  doc: unknown,
  staged: readonly StagedAsset[] = [],
) {
  const assets = await buildAssetIndex(prisma, JSON.stringify(doc), staged);
  const options = { resolveAsset: assets.resolve, rewriteText: assets.rewriteText };
  // Without HTML: the whole file is held for the length of the run (PRD N.8).
  const result = validateImportDocument(doc, { ...options, discardHtml: true });
  return { assets, result, options };
}

async function countRows(db: Tx, batchId: string): Promise<BatchCountsWithMessages> {
  const grouped = await db.importRow.groupBy({
    by: ['action'],
    where: { batchId },
    _count: { _all: true },
  });
  const counts = emptyCounts();
  for (const g of grouped) {
    counts.byAction[g.action as RowAction] = g._count._all;
    counts.total += g._count._all;
  }
  counts.errors = counts.byAction.ERROR ?? 0;
  counts.heldUndecided = await db.importRow.count({
    where: { batchId, action: 'HELD_DUPLICATE', decision: null },
  });
  const warn = await db.$queryRaw<Array<{ n: bigint }>>`
    SELECT count(*)::bigint AS n FROM "ImportRow" WHERE "batchId" = ${batchId}::uuid
      AND EXISTS (SELECT 1 FROM jsonb_array_elements("messages") m WHERE m->>'level' = 'WARNING')`;
  counts.warnings = Number(warn[0]?.n ?? 0);
  counts.processed = await db.importRow.count({ where: { batchId, committedAt: { not: null } } });
  return counts;
}

const asJson = (v: unknown) => v as Prisma.InputJsonValue;

function fileLevel(result: ImportDocumentResult): ImportMessage[] {
  return [
    ...result.fileMessages,
    ...result.stimuli.flatMap((s) =>
      s.messages.map((m) => ({ ...m, field: m.field || `stimuli[${s.index}]` })),
    ),
  ];
}

// ───────── dry run (background job) ─────────

export async function runValidation(prisma: PrismaClient, batchId: string): Promise<void> {
  const run = await loadRunner(prisma, batchId);
  if (!run || run.batch.status !== 'VALIDATING') return;
  const { batch, user } = run;
  const failBatch = async (messages: ImportMessage[]) => {
    const counts: BatchCountsWithMessages = { ...emptyCounts(), fileMessages: messages };
    await prisma.importBatch.update({
      where: { id: batchId },
      data: { status: 'FAILED', counts: asJson(counts) },
    });
  };
  if (!user || !authorize(user, 'import.run').ok)
    return failBatch([
      {
        level: 'ERROR',
        code: 'FORBIDDEN',
        field: '',
        text: 'the uploader may no longer run imports',
      },
    ]);
  const doc = await loadDocument(prisma, batchId);
  if (doc === null)
    return failBatch([
      {
        level: 'ERROR',
        code: 'PAYLOAD_MISSING',
        field: '',
        text: 'the uploaded file is gone; upload it again',
      },
    ]);

  const { result } = await validateWithAssets(prisma, doc, await loadStaged(prisma, batchId));
  if (result.fileMessages.some((m) => m.level === 'ERROR')) return failBatch(result.fileMessages);

  const ctx: PlanContext = {
    db: prisma,
    user,
    mode: batch.mode,
    refs: new RefCache(prisma),
    state: newPlanState(),
  };
  await prisma.importRow.deleteMany({ where: { batchId } });
  let buffer: Prisma.ImportRowCreateManyInput[] = [];
  const flush = async () => {
    if (buffer.length) await prisma.importRow.createMany({ data: buffer });
    buffer = [];
  };
  for (const rv of result.records) {
    const plan = await planRecord(ctx, rv);
    buffer.push({
      id: uuidv7(),
      batchId,
      rowIndex: rv.index,
      importKey: rv.importKey || `row-${rv.index + 1}`,
      action: plan.action,
      questionId: plan.action === 'HELD_DUPLICATE' ? plan.questionId : plan.questionId,
      questionCode: plan.questionCode,
      messages: asJson(plan.messages),
    });
    if (buffer.length >= ROW_CHUNK) await flush();
  }
  await flush();
  const counts = await countRows(prisma, batchId);
  counts.fileMessages = fileLevel(result);
  await prisma.importBatch.update({
    where: { id: batchId },
    data: { status: 'VALIDATED', counts: asJson(counts) },
  });
}

// ───────── decisions on held duplicates (OV-04) ─────────

export async function setDecision(
  prisma: PrismaClient,
  user: AuthUser,
  input: { batchId: string; rowIndex: number; decision: Decision | null; reason?: string | null },
): Promise<IResult<Record<never, never>>> {
  assertRun(user);
  const batch = await prisma.importBatch.findUnique({
    where: { id: input.batchId },
    select: { status: true },
  });
  if (!batch) return fail('not_found');
  if (batch.status !== 'VALIDATED') return fail('wrong_status');
  const row = await prisma.importRow.findUnique({
    where: { batchId_rowIndex: { batchId: input.batchId, rowIndex: input.rowIndex } },
    select: { id: true, action: true },
  });
  if (!row) return fail('not_found');
  if (row.action !== 'HELD_DUPLICATE') return fail('not_held');
  const reason = input.reason?.trim() || null;
  if (input.decision === 'DIFFERENT' && !reason) return fail('reason_required');
  await prisma.importRow.update({
    where: { id: row.id },
    data: {
      decision: input.decision,
      decisionReason: input.decision === 'DIFFERENT' ? reason : null,
    },
  });
  const counts = (await countRows(prisma, input.batchId)) as BatchCountsWithMessages;
  const old = await prisma.importBatch.findUniqueOrThrow({
    where: { id: input.batchId },
    select: { counts: true },
  });
  counts.fileMessages = (old.counts as unknown as BatchCountsWithMessages).fileMessages ?? [];
  await prisma.importBatch.update({
    where: { id: input.batchId },
    data: { counts: asJson(counts) },
  });
  return { ok: true };
}

export async function discardBatch(
  prisma: PrismaClient,
  user: AuthUser,
  batchId: string,
): Promise<IResult<Record<never, never>>> {
  assertRun(user);
  return prisma.$transaction(async (tx) => {
    const b = await tx.importBatch.findUnique({ where: { id: batchId }, select: { status: true } });
    if (!b) return fail('not_found');
    if (b.status !== 'VALIDATED' && b.status !== 'FAILED') return fail('wrong_status');
    await tx.importPayload.deleteMany({ where: { batchId } });
    await tx.importBatch.update({ where: { id: batchId }, data: { status: 'DISCARDED' } });
    await writeAudit(tx, {
      actorId: user.id,
      actorRole: highestRole(user.roles),
      ipHash: null,
      action: 'import.discard',
      entityType: 'ImportBatch',
      entityId: batchId,
    });
    return { ok: true as const };
  }, TX);
}

// ───────── commit (background job; one transaction per record) ─────────

export interface CommitProgress {
  processed: number;
  total: number;
}

/** Move a VALIDATED batch to COMMITTING. The partial unique index allows one committing batch at a time. */
export async function beginCommit(
  prisma: PrismaClient,
  user: AuthUser,
  batchId: string,
): Promise<IResult<Record<never, never>>> {
  assertRun(user);
  return prisma.$transaction(async (tx) => {
    const b = await tx.importBatch.findUnique({ where: { id: batchId }, select: { status: true } });
    if (!b) return fail('not_found');
    if (b.status !== 'VALIDATED') return fail('wrong_status');
    await tx.importBatch.update({ where: { id: batchId }, data: { status: 'COMMITTING' } });
    await writeAudit(tx, {
      actorId: user.id,
      actorRole: highestRole(user.roles),
      ipHash: null,
      action: 'import.commit.start',
      entityType: 'ImportBatch',
      entityId: batchId,
    });
    return { ok: true as const };
  }, TX);
}

export async function runCommit(
  prisma: PrismaClient,
  batchId: string,
  onProgress?: (p: CommitProgress) => void,
  store: AssetStore = getAssetStore(),
): Promise<void> {
  const run = await loadRunner(prisma, batchId);
  if (!run || run.batch.status !== 'COMMITTING') return;
  const { batch, user } = run;
  const finish = async (
    status: 'COMMITTED' | 'PARTIAL' | 'FAILED',
    extra: ImportMessage[] = [],
  ) => {
    const counts = await countRows(prisma, batchId);
    const old = await prisma.importBatch.findUniqueOrThrow({
      where: { id: batchId },
      select: { counts: true },
    });
    counts.fileMessages = [
      ...((old.counts as unknown as BatchCountsWithMessages).fileMessages ?? []),
      ...extra,
    ];
    await prisma.importBatch.update({
      where: { id: batchId },
      data: { status, counts: asJson(counts), committedAt: new Date() },
    });
  };
  if (!user || !authorize(user, 'import.run').ok)
    return finish('FAILED', [
      {
        level: 'ERROR',
        code: 'FORBIDDEN',
        field: '',
        text: 'the uploader may no longer run imports',
      },
    ]);
  const doc = await loadDocument(prisma, batchId);
  if (doc === null)
    return finish('FAILED', [
      {
        level: 'ERROR',
        code: 'PAYLOAD_MISSING',
        field: '',
        text: 'the uploaded file is gone; upload it again',
      },
    ]);

  const staged = await loadStaged(prisma, batchId);
  if (!(await ensureStagedAssets(prisma, store, batch.createdById, staged)))
    return finish('FAILED', [
      {
        level: 'ERROR',
        code: 'PAYLOAD_MISSING',
        field: '',
        text: 'an uploaded image is gone; upload the package again',
      },
    ]);
  const { assets, result, options } = await validateWithAssets(prisma, doc);
  const stimuli = new Map(result.stimuli.map((s) => [s.stimulusKey, s]));
  const refs = new RefCache(prisma);
  const state = newPlanState();
  const total = result.records.length;
  const rows = await prisma.importRow.findMany({
    where: { batchId },
    orderBy: { rowIndex: 'asc' },
    select: { id: true, rowIndex: true, committedAt: true, decision: true, decisionReason: true },
  });
  let done = 0;
  for (const row of rows) {
    const rv = result.records[row.rowIndex];
    if (!rv) continue;
    if (row.committedAt) {
      done++;
      continue;
    }
    const decision = { decision: row.decision as Decision | null, reason: row.decisionReason };
    // Rendered here, one record at a time; dropped with this iteration.
    const full: typeof rv = { ...rv, prepared: renderImportRecord(rv, options) };
    try {
      await prisma.$transaction(async (tx) => {
        if (rv.importKey)
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'import-key:' + rv.importKey}))`;
        const plan = await planRecord(
          { db: tx, user, mode: batch.mode, refs, state },
          full,
          decision,
        );
        const base = { messages: asJson(plan.messages), committedAt: new Date() };
        if (
          plan.action === 'ERROR' ||
          plan.action === 'HELD_DUPLICATE' ||
          plan.action === 'SKIP_IDENTICAL'
        ) {
          await tx.importRow.update({
            where: { id: row.id },
            data: {
              action: plan.action,
              questionId: plan.questionId,
              questionCode: plan.questionCode,
              ...base,
            },
          });
          return;
        }
        const r = await executeRecord(tx, { user, batchId, assets, stimuli }, full, plan);
        await tx.importRow.update({
          where: { id: row.id },
          data: {
            action: plan.action,
            questionId: r.questionId,
            versionId: r.versionId,
            questionCode: r.questionCode,
            ...base,
            messages: asJson([...plan.messages, ...r.messages]),
          },
        });
      }, TX);
    } catch (e) {
      // The record's transaction rolled back as a whole; report it on the row, keep going (E.8 step 4).
      const messages: ImportMessage[] =
        e instanceof RecordFailure
          ? e.messages
          : [
              {
                level: 'ERROR',
                code: 'COMMIT_FAILED',
                field: '',
                text: 'could not be saved; try again',
              },
            ];
      if (!(e instanceof RecordFailure))
        createLogger({ service: 'worker' }).error('import row failed', errorFields(e));
      await prisma.importRow.update({
        where: { id: row.id },
        data: {
          action: 'ERROR',
          messages: asJson([...rv.messages, ...messages]),
          committedAt: new Date(),
        },
      });
    }
    done++;
    if (done % 25 === 0 || done === total) {
      await prisma.importBatch
        .update({
          where: { id: batchId },
          data: { counts: asJson({ ...(await countRows(prisma, batchId)), fileMessages: [] }) },
        })
        .catch(() => undefined);
      onProgress?.({ processed: done, total });
    }
  }

  const counts = await countRows(prisma, batchId);
  const ok = total - (counts.byAction.ERROR ?? 0) - counts.heldUndecided;
  const status =
    counts.errors === 0 && counts.heldUndecided === 0 ? 'COMMITTED' : ok > 0 ? 'PARTIAL' : 'FAILED';
  await keepOnlyFailedRows(prisma, batchId, doc);
  await finish(status);
}

/**
 * Ends a batch whose job keeps killing the worker (the worker's reconcile calls this). It never parses
 * or renders the records, which may be what ran out of memory. In a commit, rows not yet saved become
 * errors, so the report and the failed-rows file list exactly what is missing.
 */
export async function abandonBatch(prisma: PrismaClient, batchId: string): Promise<void> {
  const batch = await prisma.importBatch.findUniqueOrThrow({
    where: { id: batchId },
    select: { status: true, counts: true },
  });
  if (batch.status !== 'VALIDATING' && batch.status !== 'COMMITTING') return;
  const message: ImportMessage = {
    level: 'ERROR',
    code: 'COMMIT_FAILED',
    field: '',
    text: 'the server could not process this file; split it into smaller files',
  };
  const kept = (batch.counts as unknown as BatchCountsWithMessages).fileMessages ?? [];
  if (batch.status === 'VALIDATING') {
    const counts: BatchCountsWithMessages = { ...emptyCounts(), fileMessages: [message] };
    await prisma.importBatch.update({
      where: { id: batchId },
      data: { status: 'FAILED', counts: asJson(counts) },
    });
    return;
  }
  await prisma.importRow.updateMany({
    where: { batchId, committedAt: null },
    data: { action: 'ERROR', messages: asJson([message]), committedAt: new Date() },
  });
  const doc = await loadDocument(prisma, batchId);
  if (doc !== null) await keepOnlyFailedRows(prisma, batchId, doc);
  const counts = await countRows(prisma, batchId);
  counts.fileMessages = [...kept, message];
  const saved = counts.total - counts.errors - counts.heldUndecided;
  await prisma.importBatch.update({
    where: { id: batchId },
    data: {
      status: saved > 0 ? 'PARTIAL' : 'FAILED',
      counts: asJson(counts),
      committedAt: new Date(),
    },
  });
}

/**
 * Report support (E.8 step 5): the payload becomes a smaller, valid import file holding ONLY the rows that did
 * not import (errors and undecided holds) plus the passages they use, ready to fix and re-upload. Deleted when
 * nothing failed.
 */
async function keepOnlyFailedRows(
  prisma: PrismaClient,
  batchId: string,
  doc: unknown,
): Promise<void> {
  const bad = await prisma.importRow.findMany({
    where: { batchId, OR: [{ action: 'ERROR' }, { action: 'HELD_DUPLICATE', decision: null }] },
    select: { rowIndex: true },
    orderBy: { rowIndex: 'asc' },
  });
  if (bad.length === 0) {
    await prisma.importPayload.deleteMany({ where: { batchId } });
    return;
  }
  const d = doc as {
    schemaVersion: string;
    mode: string;
    batchLabel?: string;
    stimuli?: Array<{ stimulusKey: string }>;
    records: Array<{ stimulus?: { stimulusKey?: string } } | null>;
  };
  const records = bad.map((b) => d.records[b.rowIndex]);
  const keys = new Set(records.map((r) => r?.stimulus?.stimulusKey));
  const failed = {
    schemaVersion: d.schemaVersion,
    mode: d.mode,
    batchLabel: `${d.batchLabel ?? 'import'} (failed rows)`,
    stimuli: (d.stimuli ?? []).filter((s) => keys.has(s.stimulusKey)),
    records,
  };
  await prisma.importPayload.update({
    where: { batchId },
    data: { json: new Uint8Array(Buffer.from(JSON.stringify(failed))) },
  });
}

export { hasError };
