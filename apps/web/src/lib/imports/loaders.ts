import type { ImportMessage } from '@hsc/content-format';
import type { Prisma, PrismaClient } from '@hsc/db';
import type {
  ImportBatchDTO,
  ImportDecision,
  ImportErrorCodeCountDTO,
  ImportMessageDTO,
  ImportReportDTO,
  ImportRowAction,
  ImportRowDTO,
  ImportRowDetailDTO,
  ImportRowFilter,
  ImportWizardStateDTO,
} from '@/dto/admin/imports';
import type { BatchCountsWithMessages } from './batch';

// Read side of the import screens. Every query lists its columns: `ImportPayload` (the uploaded file, up to
// 20 MB) is a separate table and is only opened by `loadRowDetail`, one row at a time, for the drawer.

export const HISTORY_PAGE = 50;
export const ROWS_PAGE = 100;

const BATCH_SELECT = {
  id: true,
  fileName: true,
  mode: true,
  status: true,
  counts: true,
  createdAt: true,
  committedAt: true,
  createdBy: { select: { displayName: true } },
} satisfies Prisma.ImportBatchSelect;

type BatchRow = Prisma.ImportBatchGetPayload<{ select: typeof BATCH_SELECT }>;

function toBatchDTO(b: BatchRow): ImportBatchDTO {
  const c = b.counts as unknown as BatchCountsWithMessages;
  return {
    id: b.id,
    fileName: b.fileName,
    mode: b.mode,
    status: b.status,
    counts: { total: c.total ?? 0, byAction: c.byAction ?? {} },
    createdByName: b.createdBy.displayName ?? '',
    createdAt: b.createdAt.toISOString(),
    committedAt: b.committedAt?.toISOString() ?? null,
  };
}

const toMessage = (m: ImportMessage): ImportMessageDTO => ({
  level: m.level,
  code: m.code,
  message: m.text,
  ...(m.field ? { field: m.field } : {}),
});

const messagesOf = (raw: unknown): ImportMessageDTO[] =>
  Array.isArray(raw) ? (raw as ImportMessage[]).map(toMessage) : [];

export async function loadHistory(
  prisma: PrismaClient,
  cursor?: string,
): Promise<{ batches: ImportBatchDTO[]; nextCursor: string | null }> {
  const rows = await prisma.importBatch.findMany({
    select: BATCH_SELECT,
    orderBy: { id: 'desc' }, // UUIDv7: newest first
    take: HISTORY_PAGE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 0 } : {}),
  });
  const page = rows.slice(0, HISTORY_PAGE);
  return {
    batches: page.map(toBatchDTO),
    nextCursor: rows.length > HISTORY_PAGE ? (rows[HISTORY_PAGE]?.id ?? null) : null,
  };
}

export async function loadBatchDTO(
  prisma: PrismaClient,
  batchId: string,
): Promise<ImportBatchDTO | null> {
  const b = await prisma.importBatch.findUnique({ where: { id: batchId }, select: BATCH_SELECT });
  return b ? toBatchDTO(b) : null;
}

const ROW_SELECT = {
  id: true,
  rowIndex: true,
  importKey: true,
  action: true,
  decision: true,
  questionCode: true,
  messages: true,
} satisfies Prisma.ImportRowSelect;

function toRowDTO(r: Prisma.ImportRowGetPayload<{ select: typeof ROW_SELECT }>): ImportRowDTO {
  return {
    id: r.id,
    position: r.rowIndex + 1,
    importKey: r.importKey,
    action: r.action,
    decision: r.decision as ImportDecision | null,
    questionCode: r.questionCode,
    messages: messagesOf(r.messages),
  };
}

/** Error codes on ERROR rows with counts (the report's second filter row). */
export async function loadErrorCodes(
  prisma: PrismaClient,
  batchId: string,
): Promise<ImportErrorCodeCountDTO[]> {
  const rows = await prisma.$queryRaw<Array<{ code: string; n: bigint }>>`
    SELECT m->>'code' AS code, count(DISTINCT r."id")::bigint AS n
    FROM "ImportRow" r, jsonb_array_elements(r."messages") m
    WHERE r."batchId" = ${batchId}::uuid AND r."action" = 'ERROR' AND m->>'level' = 'ERROR'
    GROUP BY 1 ORDER BY n DESC, code ASC LIMIT 30`;
  return rows.map((r) => ({ code: r.code, count: Number(r.n) }));
}

export async function loadReport(
  prisma: PrismaClient,
  batchId: string,
  filter: ImportRowFilter,
  cursor?: string,
): Promise<ImportReportDTO | null> {
  const batch = await loadBatchDTO(prisma, batchId);
  if (!batch) return null;
  const where: Prisma.ImportRowWhereInput = {
    batchId,
    ...(filter.action ? { action: filter.action } : {}),
    ...(filter.code ? { messages: { array_contains: [{ code: filter.code }] } } : {}),
  };
  // Errors first, then file order, so the thing to fix is on top (ADM-06).
  const rows = await prisma.importRow.findMany({
    where,
    select: ROW_SELECT,
    orderBy: [{ rowIndex: 'asc' }],
    take: ROWS_PAGE + 1,
    ...(cursor ? { cursor: { id: cursor } } : {}),
  });
  const page = rows.slice(0, ROWS_PAGE).map(toRowDTO);
  if (!filter.action && !cursor)
    page.sort((a, b) => Number(b.action === 'ERROR') - Number(a.action === 'ERROR'));
  return {
    batch,
    rows: page,
    nextCursor: rows.length > ROWS_PAGE ? (rows[ROWS_PAGE]?.id ?? null) : null,
    errorCodes: batch.counts.byAction.ERROR ? await loadErrorCodes(prisma, batchId) : [],
  };
}

// ───────── row detail (OV-04) ─────────

interface FileRecord {
  importKey?: unknown;
  stem?: unknown;
  options?: unknown;
  subQuestions?: unknown;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The file's version of one record. Looked up by import key: a failed-rows file renumbers its rows. */
async function recordFromPayload(
  prisma: PrismaClient,
  batchId: string,
  importKey: string,
): Promise<{ stemText: string; optionTexts: string[] }> {
  const p = await prisma.importPayload.findUnique({ where: { batchId }, select: { json: true } });
  if (!p) return { stemText: '', optionTexts: [] };
  const doc = JSON.parse(Buffer.from(p.json).toString('utf8')) as { records?: FileRecord[] };
  const rec = doc.records?.find((r) => r.importKey === importKey);
  if (!rec) return { stemText: '', optionTexts: [] };
  const options = Array.isArray(rec.options)
    ? (rec.options as Array<{ text?: unknown }>).map((o) => str(o?.text))
    : Array.isArray(rec.subQuestions)
      ? (rec.subQuestions as Array<{ prompt?: unknown }>).map((s) => str(s?.prompt))
      : [];
  return { stemText: str(rec.stem), optionTexts: options };
}

export async function loadRowDetail(
  prisma: PrismaClient,
  batchId: string,
  rowId: string,
): Promise<ImportRowDetailDTO | null> {
  const r = await prisma.importRow.findFirst({
    where: { id: rowId, batchId },
    select: { ...ROW_SELECT, questionId: true },
  });
  if (!r) return null;
  const file = await recordFromPayload(prisma, batchId, r.importKey);
  let heldAgainst: ImportRowDetailDTO['heldAgainst'] = null;
  if (r.action === 'HELD_DUPLICATE' && r.questionId) {
    const q = await prisma.question.findUnique({
      where: { id: r.questionId },
      select: {
        publicCode: true,
        versions: { orderBy: { versionNo: 'desc' }, take: 1, select: { stemSource: true } },
      },
    });
    if (q) heldAgainst = { publicCode: q.publicCode, stemText: q.versions[0]?.stemSource ?? '' };
  }
  return { ...toRowDTO(r), ...file, heldAgainst };
}

// ───────── wizard poll (ADM-04) ─────────

export async function loadWizardState(
  prisma: PrismaClient,
  batchId: string,
): Promise<ImportWizardStateDTO | null> {
  const b = await prisma.importBatch.findUnique({
    where: { id: batchId },
    select: { ...BATCH_SELECT },
  });
  if (!b) return null;
  const batch = toBatchDTO(b);
  const c = b.counts as unknown as BatchCountsWithMessages;
  const fileErrors = (c.fileMessages ?? [])
    .filter((m) => m.level === 'ERROR')
    .map((m) => ({ code: m.code, message: m.text }));
  const attention = await prisma.importRow.findMany({
    where: { batchId, OR: [{ action: 'ERROR' }, { action: 'HELD_DUPLICATE' }] },
    select: ROW_SELECT,
    orderBy: { rowIndex: 'asc' },
    take: 200,
  });
  const progress =
    b.status === 'COMMITTING' ? { done: c.processed ?? 0, total: c.total ?? 0 } : null;
  return {
    batch,
    progress,
    fileErrors,
    // The drawer loads the question text itself when opened; the list only needs the headline.
    attentionRows: attention.map((r) => ({
      ...toRowDTO(r),
      stemText: '',
      optionTexts: [],
      heldAgainst: null,
    })),
  };
}

export const isRowAction = (v: string): v is ImportRowAction =>
  ['CREATE', 'NEW_VERSION', 'SKIP_IDENTICAL', 'METADATA_ONLY', 'ERROR', 'HELD_DUPLICATE'].includes(
    v,
  );
