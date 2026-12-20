import { z } from 'zod';

/**
 * Output schemas for the import endpoints (CLAUDE.md: every response passes a Zod `.strict()` schema).
 * They are the contract the DTOs in `imports.ts` must satisfy; a field added to a loader without being
 * added here fails loudly instead of leaking to the browser.
 */
const action = z.enum([
  'CREATE',
  'NEW_VERSION',
  'SKIP_IDENTICAL',
  'METADATA_ONLY',
  'ERROR',
  'HELD_DUPLICATE',
]);
const decision = z.enum(['SAME_ADD_APPEARANCE', 'VARIANT', 'DIFFERENT']);

const message = z
  .object({
    level: z.enum(['ERROR', 'WARNING']),
    code: z.string(),
    message: z.string(),
    field: z.string().optional(),
  })
  .strict();

const row = z
  .object({
    id: z.string(),
    position: z.number().int(),
    importKey: z.string(),
    action,
    decision: decision.nullable(),
    questionCode: z.string().nullable(),
    messages: z.array(message),
  })
  .strict();

export const rowDetailSchema = row
  .extend({
    stemText: z.string(),
    optionTexts: z.array(z.string()),
    heldAgainst: z.object({ publicCode: z.string(), stemText: z.string() }).strict().nullable(),
  })
  .strict();

const batch = z
  .object({
    id: z.string(),
    fileName: z.string(),
    mode: z.enum(['CREATE_ONLY', 'UPSERT']),
    status: z.enum([
      'VALIDATING',
      'VALIDATED',
      'COMMITTING',
      'COMMITTED',
      'PARTIAL',
      'FAILED',
      'ROLLED_BACK',
      'DISCARDED',
    ]),
    counts: z.object({ total: z.number(), byAction: z.record(z.string(), z.number()) }).strict(),
    createdByName: z.string(),
    createdAt: z.string(),
    committedAt: z.string().nullable(),
  })
  .strict();

export const wizardStateSchema = z
  .object({
    batch,
    progress: z.object({ done: z.number(), total: z.number() }).strict().nullable(),
    fileErrors: z.array(z.object({ code: z.string(), message: z.string() }).strict()),
    attentionRows: z.array(rowDetailSchema),
  })
  .strict();

export const rollbackPreviewSchema = z
  .object({
    deleteCount: z.number().int(),
    archiveCount: z.number().int(),
    versionCount: z.number().int(),
    untouchedCount: z.number().int(),
  })
  .strict();

export const uploadResponseSchema = z
  .object({ batchId: z.string(), alreadyImportedAt: z.string().nullable() })
  .strict();

export const uploadErrorSchema = z
  .object({ error: z.string(), message: z.string().optional() })
  .strict();

// ───────── inputs ─────────
export const batchIdInput = z.object({ batchId: z.uuid() }).strict();
export const rowInput = z.object({ batchId: z.uuid(), rowId: z.uuid() }).strict();
export const decisionInput = z
  .object({ batchId: z.uuid(), rowId: z.uuid(), decision, reason: z.string().max(500) })
  .strict();
export const rollbackConfirmInput = z
  .object({ batchId: z.uuid(), typedName: z.string().max(300) })
  .strict();
export const uploadHeadersInput = z
  .object({
    fileName: z.string().min(1).max(200),
    mode: z.enum(['CREATE_ONLY', 'UPSERT']),
  })
  .strict();
