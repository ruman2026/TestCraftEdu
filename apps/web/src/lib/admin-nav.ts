import { can, type Action, type AuthUser, type Resource } from '@/lib/auth/authorize';
import type { Dict } from '@/i18n';

export interface NavItem {
  key: keyof Dict['admin']['nav'];
  href: string;
  /** The same action the route enforces on the server, so the menu can never offer what the route denies. */
  action: Action;
  /** The resource the route authorizes with (ADM-26: Content Admin reads only their own actions, so `scope: 'own'`). */
  resource?: Resource;
  /** False until the slice that builds the screen lands; unbuilt items are hidden in production (no dead links). */
  built: boolean;
  slice: string;
}

/** Order is the order shown. Flip `built` in the slice that adds the route. */
export const ADMIN_NAV: readonly NavItem[] = [
  { key: 'home', href: '/admin', action: 'admin.access', built: true, slice: 'P1-S2' },
  {
    key: 'academic',
    href: '/admin/academic',
    action: 'academic.manage',
    built: true,
    slice: 'P1-S3',
  },
  {
    key: 'examBodies',
    href: '/admin/exam-bodies',
    action: 'academic.manage',
    built: true,
    slice: 'P1-S3',
  },
  {
    key: 'examSources',
    href: '/admin/exam-sources',
    action: 'academic.manage',
    built: true,
    slice: 'P2-S9a',
  },
  { key: 'imports', href: '/admin/imports', action: 'import.run', built: true, slice: 'P1-S6' },
  {
    // `question.view`: the payments Admin reads the list for reports context; only content roles edit (P2-S9a).
    key: 'questions',
    href: '/admin/questions',
    action: 'question.view',
    built: true,
    slice: 'P1-S8',
  },
  {
    key: 'duplicates',
    href: '/admin/duplicates',
    action: 'question.edit',
    built: true,
    slice: 'P2-S9a',
  },
  {
    key: 'bulkActions',
    href: '/admin/bulk-actions',
    action: 'question.edit',
    built: true,
    slice: 'P2-S9a',
  },
  { key: 'reports', href: '/admin/reports', action: 'report.handle', built: true, slice: 'P2-S5' },
  {
    key: 'modelTests',
    href: '/admin/model-tests',
    action: 'exam.manage',
    built: true,
    slice: 'P2-S6b',
  },
  {
    key: 'payments',
    href: '/admin/payments',
    action: 'payment.review',
    built: true,
    slice: 'P2-S8b',
  },
  { key: 'plans', href: '/admin/plans', action: 'plan.manage', built: true, slice: 'P2-S8b' },
  {
    key: 'paymentAccounts',
    href: '/admin/payment-accounts',
    action: 'plan.manage',
    built: true,
    slice: 'P2-S8b',
  },
  // P2-S9b: platform admin. Accounts and notices are Admin + Super Admin; settings are Super Admin only; the audit log
  // is open to Content Admin (own actions), Admin and Super Admin.
  { key: 'users', href: '/admin/users', action: 'user.view', built: true, slice: 'P2-S9b' },
  { key: 'notices', href: '/admin/notices', action: 'notice.manage', built: true, slice: 'P2-S9b' },
  {
    key: 'settings',
    href: '/admin/settings',
    action: 'settings.manage',
    built: true,
    slice: 'P2-S9b',
  },
  {
    key: 'audit',
    href: '/admin/audit',
    action: 'audit.view',
    resource: { scope: 'own' },
    built: true,
    slice: 'P2-S9b',
  },
];

/** Items this user may open. `includeUnbuilt` is only for the preview gallery (shows the role differences). */
export function visibleNav(user: AuthUser, opts: { includeUnbuilt?: boolean } = {}): NavItem[] {
  return ADMIN_NAV.filter(
    (i) => (i.built || opts.includeUnbuilt) && can(user, i.action, i.resource),
  );
}

/** ADM-01 primary action (Content Admin): hidden until the import wizard exists. */
export function canStartImport(user: AuthUser, opts: { includeUnbuilt?: boolean } = {}): boolean {
  return (
    can(user, 'import.run') &&
    (opts.includeUnbuilt === true || ADMIN_NAV.some((i) => i.key === 'imports' && i.built))
  );
}
