import type { Role } from '@hsc/db';

/** The signed-in user as the authorization layer sees it (PRD I.6 cached context). */
export interface AuthUser {
  id: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  roles: readonly Role[];
  emailVerified: boolean;
  /** Content Editor subject assignments (PRD C.0). Empty = all subjects. Loaded from P1-S3 on. */
  editorSubjectIds: readonly string[];
}

export interface Resource {
  /** Owner of the thing being accessed (sessions, bookmarks, ...): must equal user.id. */
  ownerId?: string;
  /** Subject of a question, for Content Editor scoping. */
  subjectId?: string;
  /** Audit viewer: Content Admin may only read their own actions. */
  scope?: 'own' | 'all';
  /** Target of user-management actions. */
  targetUserId?: string;
}

type RoleSet = readonly Role[];
const ALL_AUTHENTICATED: RoleSet = [
  'STUDENT',
  'TEACHER',
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
];
const STAFF: RoleSet = ['CONTENT_EDITOR', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'];

interface ActionDef {
  /** Roles that grant the action (the C.0 columns marked ✓). */
  roles: RoleSet;
  /** Guests may perform it (only public browsing). */
  guest?: true;
}

/**
 * PRD C.0, row by row. The matrix is NOT "Super Admin can do everything": Super Admin has no
 * "Submit payment" and Admin has no "Paper Builder". A table-driven test checks every cell.
 * Default deny: an action not listed here does not exist, and `authorize` fails closed.
 */
export const ACTIONS = {
  'content.browse': { roles: ALL_AUTHENTICATED, guest: true },
  'practice.use': { roles: ALL_AUTHENTICATED },
  'payment.submit': { roles: ['STUDENT', 'TEACHER'] },
  'paper.build': { roles: ['TEACHER', 'SUPER_ADMIN'] },
  'question.edit': { roles: ['CONTENT_EDITOR', 'CONTENT_ADMIN', 'SUPER_ADMIN'] },
  // P2-S9a (UI inventory ADM-07: "Admin read-only in Phase 2 for reports context"): list questions without being able to
  // change them. Admin gets nothing else of the content screens; `question.edit` stays Editor / Content Admin / Super Admin.
  'question.view': { roles: STAFF },
  // P2-S9a (UI inventory ADM-12, OV-27, ADM-09 `examOnly`, ADM-13; PRD J.13 "Content Admin: merge"): the Content Admin tier of
  // question work: merge two questions, flip `examOnly`, see and undo other members' bulk actions.
  'question.manage': { roles: ['CONTENT_ADMIN', 'SUPER_ADMIN'] },
  'question.publish': { roles: ['CONTENT_EDITOR', 'CONTENT_ADMIN', 'SUPER_ADMIN'] },
  'import.run': { roles: ['CONTENT_ADMIN', 'SUPER_ADMIN'] },
  'academic.manage': { roles: ['CONTENT_ADMIN', 'SUPER_ADMIN'] },
  'report.handle': { roles: STAFF },
  // P2-S5 (PRD C.8, J.8, UI inventory OV-35): hide a question on a copyright concern. Admin and Super Admin only.
  'question.hide': { roles: ['ADMIN', 'SUPER_ADMIN'] },
  'payment.review': { roles: ['ADMIN', 'SUPER_ADMIN'] },
  'plan.manage': { roles: ['ADMIN', 'SUPER_ADMIN'] },
  'teacher.approve': { roles: ['ADMIN', 'SUPER_ADMIN'] },
  'settings.manage': { roles: ['SUPER_ADMIN'] },
  'role.assign': { roles: ['SUPER_ADMIN'] },
  'audit.view': { roles: ['CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'] },
  // Not rows of C.0 but required by P1-S2 screens: reaching /admin (ADM-01), suspend/restore
  // (UI_PAGE_INVENTORY OV-32: Admin, Super Admin), and own-session management (AUTH-06).
  'admin.access': { roles: STAFF },
  'user.suspend': { roles: ['ADMIN', 'SUPER_ADMIN'] },
  'session.manage': { roles: ALL_AUTHENTICATED },
  // P2-S4 (PRD C.14, C.1): own profile and settings, and the account-deletion request (OV-20). Owner only.
  'account.manage': { roles: ALL_AUTHENTICATED },
  // P2-S6a (PRD G.7, STU-06..08): reading, saving to and submitting an attempt. Owner only, staff included. Starting
  // an exam is `practice.use` (C.0 row "Practice, bookmarks, mistakes, exams").
  'exam.attempt': { roles: ALL_AUTHENTICATED },
  // P2-S6b (UI inventory ADM-23/24, OV-42/43; assumption in UI_PAGE_INVENTORY §D.2): authoring platform model tests.
  // PRD C.0 has no exam-authoring row; Content Admin, Admin and Super Admin, as the founder directed.
  'exam.manage': { roles: ['CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'] },
  // P2-S9b (UI inventory ADM-20/21, ADM-22, ADM-26 export; PRD C.0, J.14). Finding and reading accounts is the payments
  // Admin's job (ADM-20/21: Admin, Super Admin; role assignment stays `role.assign`, Super Admin only). Notices are
  // broadcast by Admin and Super Admin. The audit CSV export is Super Admin only; viewing is `audit.view`.
  'user.view': { roles: ['ADMIN', 'SUPER_ADMIN'] },
  'notice.manage': { roles: ['ADMIN', 'SUPER_ADMIN'] },
  'audit.export': { roles: ['SUPER_ADMIN'] },
} as const satisfies Record<string, ActionDef>;

export type Action = keyof typeof ACTIONS;

export type Decision = { ok: true } | { ok: false; reason: 'unauthenticated' | 'forbidden' };
const ALLOW: Decision = { ok: true };
const UNAUTH: Decision = { ok: false, reason: 'unauthenticated' };
const FORBID: Decision = { ok: false, reason: 'forbidden' };

/**
 * Every route and server action calls this BEFORE any data access (PRD L.10). Default deny.
 * Unauthenticated (no user or not ACTIVE) -> 401; authenticated but not allowed -> 403.
 */
export function authorize(
  user: AuthUser | null,
  action: Action,
  resource: Resource = {},
): Decision {
  const def: ActionDef | undefined = (ACTIONS as Record<string, ActionDef>)[action];
  if (!def) return FORBID;

  if (user === null || user.status !== 'ACTIVE') return def.guest ? ALLOW : UNAUTH;

  // A user whose STUDENT row is missing still counts as a student (defence in depth); users hold
  // several roles and the union of their roles applies.
  const roles: RoleSet = user.roles.length === 0 ? ['STUDENT'] : user.roles;
  const granting = roles.filter((r) => def.roles.includes(r));
  if (granting.length === 0) return FORBID;

  switch (action) {
    case 'session.manage':
    case 'account.manage':
    case 'exam.attempt':
      // Ownership: user id must match; no staff role may manage another user's sessions.
      return resource.ownerId === user.id ? ALLOW : FORBID;

    case 'question.edit':
    case 'question.publish':
    case 'report.handle': {
      // Content Editors are limited to their assigned subjects; Content Admin / Super Admin are not.
      const unscoped = granting.some(
        (r) => r === 'CONTENT_ADMIN' || r === 'ADMIN' || r === 'SUPER_ADMIN',
      );
      if (unscoped || user.editorSubjectIds.length === 0 || resource.subjectId === undefined)
        return ALLOW;
      return user.editorSubjectIds.includes(resource.subjectId) ? ALLOW : FORBID;
    }

    case 'audit.view': {
      const wide = granting.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
      return wide || resource.scope === 'own' ? ALLOW : FORBID;
    }

    case 'user.suspend':
      return resource.targetUserId === user.id ? FORBID : ALLOW;

    default:
      return ALLOW;
  }
}

export function can(user: AuthUser | null, action: Action, resource: Resource = {}): boolean {
  return authorize(user, action, resource).ok;
}
