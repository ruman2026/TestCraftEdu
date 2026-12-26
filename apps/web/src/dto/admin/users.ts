import { z } from 'zod';

// ADM-20 / ADM-21 (PRD C.1, C.0, L.9, J.9). A list masks the email (`ra•••@gmail.com`); only the detail page (Admin and
// Super Admin) shows it in full. Nothing here carries a session token, a password hash, an IP hash or a payment sender
// number. Every response is parsed by one of these `.strict()` schemas.

export const ADMIN_USERS_PAGE_SIZE = 25;
export const ADMIN_USERS_MAX_PAGE_SIZE = 100;

const role = z.enum([
  'STUDENT',
  'TEACHER',
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
]);
const userStatus = z.enum(['ACTIVE', 'SUSPENDED', 'DELETED']);
export const userIdParam = z.object({ userId: z.uuid() }).strict();

export const userListQuery = z
  .object({
    /** Email (part of it), display name, or the 6-character reference code. */
    q: z.string().trim().min(1).max(80).optional(),
    role: role.optional(),
    status: userStatus.optional(),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(10_000).optional(),
  })
  .strict();
export type UserListQuery = z.infer<typeof userListQuery>;

export const userRowSchema = z
  .object({
    id: z.uuid(),
    displayName: z.string(),
    emailMasked: z.string(),
    referenceCode: z.string(),
    roles: z.array(role).max(6),
    status: userStatus,
    /** The plan in effect now; null = the free plan. */
    planNameBn: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .strict();
export type UserRowDTO = z.infer<typeof userRowSchema>;

export const userListSchema = z
  .object({
    items: z.array(userRowSchema).max(ADMIN_USERS_MAX_PAGE_SIZE),
    nextCursor: z.string().max(200).nullable(),
  })
  .strict();
export type UserListDTO = z.infer<typeof userListSchema>;

// ───────── ADM-21 ─────────

const subjectOption = z
  .object({ id: z.uuid(), code: z.string(), nameBn: z.string(), nameEn: z.string() })
  .strict();
export type SubjectOptionDTO = z.infer<typeof subjectOption>;

export const userDetailSchema = z
  .object({
    profile: z
      .object({
        id: z.uuid(),
        displayName: z.string(),
        email: z.string(),
        emailVerified: z.boolean(),
        status: userStatus,
        referenceCode: z.string(),
        hscYear: z.number().int().nullable(),
        uiLanguage: z.enum(['BN', 'EN']),
        createdAt: z.iso.datetime(),
        deleteRequestedAt: z.iso.datetime().nullable(),
      })
      .strict(),
    roles: z
      .array(
        z
          .object({
            role,
            grantedAt: z.iso.datetime(),
            grantedByName: z.string().nullable(),
          })
          .strict(),
      )
      .max(6),
    /** Content Editor scope. Empty = every subject (PRD C.0). */
    editorSubjects: z.array(subjectOption).max(200),
    entitlements: z
      .array(
        z
          .object({
            id: z.uuid(),
            planCode: z.string(),
            planNameBn: z.string(),
            source: z.string(),
            status: z.enum(['ACTIVE', 'REVOKED']),
            startsAt: z.iso.datetime(),
            endsAt: z.iso.datetime(),
            /** ACTIVE and inside its window right now. */
            inEffect: z.boolean(),
          })
          .strict(),
      )
      .max(20),
    payments: z
      .array(
        z
          .object({
            id: z.uuid(),
            status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REVERSED']),
            planNameBn: z.string(),
            amountBdt: z.number().int(),
            submittedAt: z.iso.datetime(),
          })
          .strict(),
      )
      .max(10),
    sessions: z
      .array(
        z
          .object({
            id: z.uuid(),
            device: z.string(),
            createdAt: z.iso.datetime(),
            expiresAt: z.iso.datetime(),
          })
          .strict(),
      )
      .max(20),
    audit: z
      .array(
        z
          .object({
            id: z.uuid(),
            action: z.string(),
            actorName: z.string().nullable(),
            createdAt: z.iso.datetime(),
          })
          .strict(),
      )
      .max(10),
    /** What THIS viewer may do here (the server actions authorize again). */
    viewer: z
      .object({
        isSelf: z.boolean(),
        canAssignRoles: z.boolean(),
        canSuspend: z.boolean(),
        canManageEntitlements: z.boolean(),
      })
      .strict(),
    /** Only for a viewer who can assign roles (OV-31). */
    subjectOptions: z.array(subjectOption).max(200),
    /** Only for a viewer who can grant (OV-33): purchasable, not free, not retired. */
    grantablePlans: z.array(z.object({ code: z.string(), nameBn: z.string() }).strict()).max(50),
  })
  .strict();
export type UserDetailDTO = z.infer<typeof userDetailSchema>;

// ───────── inputs of the server actions ─────────

const reason = z.string().trim().min(1).max(500);
export const suspendInput = z.object({ reason }).strict();
export const restoreInput = z.object({ reason }).strict();
/** OV-31: roles to add and remove (staff roles only) and, for a Content Editor, the full subject set. */
export const STAFF_ASSIGNABLE_ROLES = [
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
] as const;
const assignable = z.enum(STAFF_ASSIGNABLE_ROLES);
export const accessInput = z
  .object({
    grant: z.array(assignable).max(4).optional(),
    revoke: z.array(assignable).max(4).optional(),
    subjectIds: z.array(z.uuid()).max(200).optional(),
    reason: reason.optional(),
  })
  .strict();
export type AccessInput = z.infer<typeof accessInput>;
