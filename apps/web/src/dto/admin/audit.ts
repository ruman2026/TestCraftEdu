import { z } from 'zod';

// ADM-26 (PRD J.14, L.9). The viewer shows who did what and the before/after JSON; it never carries the IP hash. A Content
// Admin sees only their own actions (the service forces the filter, whatever the query says).

export const AUDIT_PAGE_SIZE = 25;
export const AUDIT_MAX_PAGE_SIZE = 100;
/** The CSV export streams in batches and stops here (memory stays bounded; narrow the filters for more). */
export const AUDIT_EXPORT_MAX_ROWS = 50_000;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const auditQuery = z
  .object({
    /** A staff member's user id (resolved from the actor picker on the page). */
    actor: z.uuid().optional(),
    /** A question public code (`Q7K2M9P`) or any entity id (uuid). */
    entity: z.string().trim().min(1).max(60).optional(),
    /** Matches the start of the action name: `question.` lists every question action. */
    action: z.string().trim().min(1).max(60).optional(),
    from: day.optional(),
    to: day.optional(),
    cursor: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(10_000).optional(),
  })
  .strict();
export type AuditQuery = z.infer<typeof auditQuery>;

export const auditRowSchema = z
  .object({
    id: z.uuid(),
    createdAt: z.iso.datetime(),
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    actorRole: z.string().nullable(),
    action: z.string(),
    entityType: z.string(),
    entityId: z.string(),
    /** `Q7K2M9P` for a question, else null. */
    entityCode: z.string().nullable(),
    /** Where the entity can be opened by THIS viewer (null: no screen, or the role may not open it). */
    entityHref: z.string().nullable(),
    before: z.json().nullable(),
    after: z.json().nullable(),
  })
  .strict();
export type AuditRowDTO = z.infer<typeof auditRowSchema>;

export const auditListSchema = z
  .object({
    items: z.array(auditRowSchema).max(AUDIT_MAX_PAGE_SIZE),
    nextCursor: z.string().max(100).nullable(),
    /** Content Admin: "own actions only". Admin and Super Admin: everything. */
    scope: z.enum(['own', 'all']),
  })
  .strict();
export type AuditListDTO = z.infer<typeof auditListSchema>;

/** Staff the actor filter can offer (display name + id; no email). */
export const auditActorOptionSchema = z
  .object({ id: z.uuid(), displayName: z.string(), role: z.string() })
  .strict();
export type AuditActorOption = z.infer<typeof auditActorOptionSchema>;
