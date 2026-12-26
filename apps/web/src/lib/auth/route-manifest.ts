import type { Action, Resource, AuthUser } from './authorize';

/**
 * Every protected route and the action it requires (PRD L.10). The 401/403 tests are generated from
 * this list, so a new protected route that is not listed here is caught in review, and listing it
 * gives it guest / wrong-role / owner tests for free.
 *
 * `planned: true` rows are routes that arrive in a later slice. They are checked now at the
 * authorization level (B.1 criterion 9); the slice that builds the route flips `planned` off and
 * adds the HTTP-level test.
 */
export interface RouteEntry {
  path: string;
  kind: 'page' | 'api';
  action: Action;
  /** Resource the route would derive from the request, given the signed-in user. */
  resource?: (user: AuthUser) => Resource;
  planned?: { slice: string };
}

const own = (u: AuthUser): Resource => ({ ownerId: u.id });
/** ADM-26: a Content Admin may open the audit log, but only for their own actions (PRD C.0). */
const ownActions = (): Resource => ({ scope: 'own' });

export const ROUTE_MANIFEST: readonly RouteEntry[] = [
  { path: '/admin', kind: 'page', action: 'admin.access' }, // ADM-01
  { path: '/me/devices', kind: 'page', action: 'session.manage', resource: own }, // AUTH-06
  { path: '/me/mistakes', kind: 'page', action: 'practice.use' }, // STU-11
  { path: '/me/bookmarks', kind: 'page', action: 'practice.use' }, // STU-12
  { path: '/me/settings', kind: 'page', action: 'account.manage', resource: own }, // STU-15, OV-20
  { path: '/me/reports', kind: 'page', action: 'practice.use' }, // STU-13
  { path: '/me/payments', kind: 'page', action: 'payment.submit', resource: own }, // STU-17 (P2-S8a)
  { path: '/premium/[planCode]', kind: 'page', action: 'payment.submit' }, // STU-16 (P2-S8a)
  { path: '/api/payments', kind: 'api', action: 'payment.submit' }, // submit (POST), STU-16
  { path: '/api/me/verification/resend', kind: 'api', action: 'account.manage', resource: own }, // OV-13
  { path: '/admin/reports', kind: 'page', action: 'report.handle' }, // ADM-14
  { path: '/admin/model-tests', kind: 'page', action: 'exam.manage' }, // ADM-23 (P2-S6b)
  { path: '/admin/model-tests/[examId]', kind: 'page', action: 'exam.manage' }, // ADM-24 (+ OV-42, OV-43)
  { path: '/admin/payments', kind: 'page', action: 'payment.review' }, // ADM-15 (P2-S8b)
  { path: '/admin/payments/[paymentId]', kind: 'page', action: 'payment.review' }, // ADM-16 (+ OV-33, OV-36..OV-40)
  { path: '/admin/plans', kind: 'page', action: 'plan.manage' }, // ADM-17
  { path: '/admin/plans/[planId]', kind: 'page', action: 'plan.manage' }, // ADM-18
  { path: '/admin/payment-accounts', kind: 'page', action: 'plan.manage' }, // ADM-19 (+ OV-41)
  { path: '/api/admin/payments', kind: 'api', action: 'payment.review' }, // list (GET)
  { path: '/api/admin/payments/[paymentId]', kind: 'api', action: 'payment.review' }, // detail (GET), edit pending (PATCH)
  { path: '/api/admin/payments/[paymentId]/approve', kind: 'api', action: 'payment.review' },
  { path: '/api/admin/payments/[paymentId]/reject', kind: 'api', action: 'payment.review' },
  { path: '/api/admin/payments/[paymentId]/reopen', kind: 'api', action: 'payment.review' },
  { path: '/api/admin/payments/[paymentId]/reverse', kind: 'api', action: 'payment.review' },
  { path: '/api/admin/plans', kind: 'api', action: 'plan.manage' }, // list (GET), create (POST)
  { path: '/api/admin/plans/[planId]', kind: 'api', action: 'plan.manage' }, // GET, PATCH
  { path: '/api/admin/payment-accounts', kind: 'api', action: 'plan.manage' }, // list (GET), create (POST)
  { path: '/api/admin/payment-accounts/[id]', kind: 'api', action: 'plan.manage' }, // PATCH
  { path: '/api/admin/users/[userId]/entitlements', kind: 'api', action: 'payment.review' }, // grant (POST), OV-33
  { path: '/api/admin/entitlements/[id]/revoke', kind: 'api', action: 'payment.review' }, // revoke (POST), OV-33
  { path: '/api/bookmarks', kind: 'api', action: 'practice.use' }, // list (GET)
  { path: '/api/bookmarks/[publicCode]', kind: 'api', action: 'practice.use' }, // toggle (POST, DELETE)
  { path: '/api/mistakes', kind: 'api', action: 'practice.use' }, // list (GET)
  { path: '/api/mistakes/[publicCode]', kind: 'api', action: 'practice.use' }, // remove, undo
  { path: '/api/me/status', kind: 'api', action: 'practice.use' }, // dots + bookmark state
  { path: '/api/me/home', kind: 'api', action: 'practice.use' }, // Home strips
  { path: '/exams', kind: 'page', action: 'practice.use' }, // STU-03
  { path: '/exams/new', kind: 'page', action: 'practice.use' }, // STU-04
  { path: '/exams/[examId]', kind: 'page', action: 'practice.use' }, // STU-05
  { path: '/exams/attempt/[attemptId]', kind: 'page', action: 'exam.attempt', resource: own }, // STU-06
  {
    path: '/exams/attempt/[attemptId]/result',
    kind: 'page',
    action: 'exam.attempt',
    resource: own,
  }, // STU-07
  {
    path: '/exams/attempt/[attemptId]/review',
    kind: 'page',
    action: 'exam.attempt',
    resource: own,
  }, // STU-08
  { path: '/api/exams', kind: 'api', action: 'practice.use' }, // create custom / board-paper exam (POST)
  { path: '/api/exams/preview', kind: 'api', action: 'practice.use' }, // STU-04 count
  { path: '/api/exams/hub', kind: 'api', action: 'practice.use' }, // STU-03
  { path: '/api/exams/topics', kind: 'api', action: 'practice.use' }, // STU-04 টাইপ list
  { path: '/api/attempts', kind: 'api', action: 'practice.use' }, // start (POST)
  { path: '/api/attempts/[attemptId]', kind: 'api', action: 'exam.attempt', resource: own }, // load (GET)
  {
    path: '/api/attempts/[attemptId]/claim-device',
    kind: 'api',
    action: 'exam.attempt',
    resource: own,
  },
  { path: '/api/attempts/[attemptId]/answers', kind: 'api', action: 'exam.attempt', resource: own },
  { path: '/api/attempts/[attemptId]/submit', kind: 'api', action: 'exam.attempt', resource: own },
  { path: '/api/attempts/[attemptId]/result', kind: 'api', action: 'exam.attempt', resource: own },
  { path: '/api/attempts/[attemptId]/review', kind: 'api', action: 'exam.attempt', resource: own },
  { path: '/admin/academic', kind: 'page', action: 'academic.manage' }, // ADM-02
  { path: '/admin/exam-bodies', kind: 'page', action: 'academic.manage' }, // ADM-03
  { path: '/admin/imports/new', kind: 'page', action: 'import.run' }, // ADM-04
  { path: '/admin/imports', kind: 'page', action: 'import.run' }, // ADM-05
  { path: '/admin/imports/[batchId]', kind: 'page', action: 'import.run' }, // ADM-06
  { path: '/api/admin/imports', kind: 'api', action: 'import.run' }, // upload (POST)
  { path: '/api/admin/imports/[batchId]/failed-rows', kind: 'api', action: 'import.run' },
  { path: '/admin/questions', kind: 'page', action: 'question.view' }, // ADM-07 (Admin reads; content roles edit, P2-S9a)
  { path: '/admin/questions/new', kind: 'page', action: 'question.edit' }, // ADM-10 (P2-S9a)
  { path: '/admin/questions/[publicCode]', kind: 'page', action: 'question.edit' }, // ADM-08
  { path: '/admin/questions/[publicCode]/edit', kind: 'page', action: 'question.edit' }, // ADM-09 (+ OV-21..OV-26)
  { path: '/admin/exam-sources', kind: 'page', action: 'academic.manage' }, // ADM-11 (+ OV-28)
  { path: '/admin/duplicates', kind: 'page', action: 'question.edit' }, // ADM-12 (+ OV-27; merge: question.manage)
  { path: '/admin/bulk-actions', kind: 'page', action: 'question.edit' }, // ADM-13
  { path: '/media/[...key]', kind: 'api', action: 'question.edit' }, // question images (admin until R2)
  { path: '/admin/users', kind: 'page', action: 'user.view' }, // ADM-20 (P2-S9b)
  { path: '/admin/users/[userId]', kind: 'page', action: 'user.view' }, // ADM-21 (+ OV-31 role.assign, OV-32 user.suspend, OV-33)
  { path: '/admin/notices', kind: 'page', action: 'notice.manage' }, // ADM-22 (+ OV-30)
  { path: '/admin/settings', kind: 'page', action: 'settings.manage' }, // ADM-25 (+ OV-29)
  { path: '/admin/audit', kind: 'page', action: 'audit.view', resource: ownActions }, // ADM-26: Content Admin sees own actions only
  { path: '/api/admin/audit/export', kind: 'api', action: 'audit.export' }, // ADM-26 CSV export (GET), Super Admin only
];

/** Public (guest-allowed) auth pages are not protected routes and are intentionally absent. */
export const PUBLIC_AUTH_PATHS = [
  '/login',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
] as const;
