import type { ReactNode } from 'react';
import type { Role } from '@hsc/db';
import { getDict, type Lang } from '@/i18n';
import { canStartImport, visibleNav } from '@/lib/admin-nav';
import { can } from '@/lib/auth/authorize';
import { neededRoleFor } from '@/lib/auth/needed-role';
import { LoginView, type LoginStatus } from '@/components/auth/login-view';
import { ForgotView, type ForgotStatus } from '@/components/auth/forgot-view';
import { SignupView, type SignupStatus } from '@/components/auth/signup-view';
import { ResetView, type ResetStatus } from '@/components/auth/reset-view';
import { VerifyView, type VerifyStatus } from '@/components/auth/verify-view';
import { DevicesView, type DevicesStatus } from '@/components/auth/devices-view';
import { AdminHomeView, type AdminHomeStatus } from '@/components/admin/admin-home-view';
import { AcademicView, type AcademicStatus } from '@/components/admin/academic-view';
import { ExamBodiesView, type ExamBodiesStatus } from '@/components/admin/exam-bodies-view';
import type { TreePreview } from '@/components/admin/academic-tree';
import type { BodiesPreview } from '@/components/admin/exam-bodies-view';
import {
  ImportWizardView,
  type WizardPhase,
  type WizardPreview,
} from '@/components/admin/imports/import-wizard-view';
import {
  ImportHistoryView,
  type ImportHistoryStatus,
} from '@/components/admin/imports/import-history-view';
import {
  ImportReportView,
  type ImportReportStatus,
  type ReportPreview,
} from '@/components/admin/imports/import-report-view';
import { formatWhen } from '@/components/admin/imports/chips';
import {
  QuestionListView,
  type QuestionListStatus,
} from '@/components/admin/questions/question-list-view';
import {
  QuestionPreviewView,
  type QuestionPreviewStatus,
} from '@/components/admin/questions/question-preview-view';
import * as im from './import-mocks';
import * as qm from './question-mocks';
import * as cm from './content-admin-mocks';
import {
  QuestionEditorView,
  type EditorGalleryPreview,
  type EditorViewStatus,
} from '@/components/admin/editor/question-editor-view';
import { NewQuestionView } from '@/components/admin/editor/new-question-view';
import {
  DuplicatesView,
  type DuplicatesStatus,
} from '@/components/admin/duplicates/duplicates-view';
import { BulkActionsView, type BulkPageStatus } from '@/components/admin/bulk/bulk-actions-view';
import { ExamSourcesView, type SourcesStatus } from '@/components/admin/sources/exam-sources-view';
import type { EditorDTO } from '@/dto/admin/editor';
import type { Action, Resource } from '@/lib/auth/authorize';
import * as plm from './platform-admin-mocks';
import { AdminShell } from '@/components/layout/admin-shell';
import { UsersListView, type UsersListStatus } from '@/components/admin/platform/users-list-view';
import {
  UserDetailView,
  type UserDetailStatus,
  type UserOverlay,
} from '@/components/admin/platform/user-detail-view';
import {
  NoticesView as NoticesAdminView,
  type NoticesStatus,
} from '@/components/admin/platform/notices-view';
import {
  SettingsView as SettingsAdminView,
  type SettingsStatus,
} from '@/components/admin/platform/settings-view';
import { AuditView, type AuditStatus } from '@/components/admin/platform/audit-view';
import type { SettingKey } from '@/lib/settings/registry';
import * as sm from './student-mocks';
import * as em from './exam-mocks';
import { ExamBuilderScreen } from '@/components/exam/builder-screen';
import { ExamsHubScreen } from '@/components/exam/hub-screen';
import { ExamIntroScreen } from '@/components/exam/intro-screen';
import { ExamResultScreen } from '@/components/exam/result-screen';
import { ExamReviewScreen } from '@/components/exam/review-screen';
import { LiveExamPageView } from '@/components/exam/live/page-view';
import type { LivePreview } from '@/components/exam/live/live-exam';
import * as rm from './report-mocks';
import { ReportButton } from '@/components/student/report-button';
import { MyReportsView } from '@/components/student/my-reports-view';
import { MeView, ProgressView } from '@/components/student/me-views';
import { NoticesView } from '@/components/student/notices-view';
import * as dm from './me-mocks';
import * as pm from './plan-mocks';
import { PricingPageView } from '@/components/student/pricing-page-view';
import { CheckoutScreen } from '@/components/student/checkout-views';
import { PaymentsView } from '@/components/student/payments-views';
import { PlanLimitSheet } from '@/components/student/plan-limit-sheet';
import { VerifyEmailSheet, type VerifyPhase } from '@/components/student/verify-email-sheet';
import { studentCopy } from '@/components/student/copy';
import {
  ReportsQueueView,
  type ReportsQueueStatus,
} from '@/components/admin/reports/reports-queue-view';
import {
  ModelTestsListView,
  type ModelTestsListStatus,
} from '@/components/admin/model-tests/list-view';
import { ModelTestEditorView, type EditorStatus } from '@/components/admin/model-tests/editor-view';
import * as mm from './model-test-mocks';
import { PaymentsListView, type PaymentsListStatus } from '@/components/admin/payments/list-view';
import {
  PaymentDetailView,
  type DetailOverlay,
  type PaymentDetailStatus,
} from '@/components/admin/payments/detail-view';
import { PlansListView, type PlansListStatus } from '@/components/admin/payments/plans-view';
import {
  PlanEditorView,
  type PlanEditorStatus,
} from '@/components/admin/payments/plan-editor-view';
import { AccountsView, type AccountsStatus } from '@/components/admin/payments/accounts-view';
import * as pam from './payment-admin-mocks';
import { StudentShell } from '@/components/layout/student-shell';
import { SearchPageView } from '@/components/student/search-page-views';
import type { SearchPreview } from '@/components/student/search-screen';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { HomeScreen } from '@/components/student/home-screen';
import { PersonalListView } from '@/components/student/personal-list-views';
import { SettingsView } from '@/components/student/settings-views';
import {
  BoardChooserPageView,
  BoardPaperPageView,
  BoardPapersPageView,
  BoardSubjectsPageView,
  BoardYearsPageView,
} from '@/components/student/board-page-views';
import {
  HscChapterPageView,
  HscChaptersPageView,
  HscPapersPageView,
  HscSubjectsPageView,
} from '@/components/student/hsc-page-views';
import { AboutPageView } from '@/components/student/about-page-view';
import {
  PracticeHubPageView,
  PracticeSessionPageView,
} from '@/components/student/practice-page-views';
import {
  QuestionAside,
  QuestionScreen,
  type QuestionScreenPreview,
} from '@/components/student/question-screen';
import { toQuestionIslandProps, type QuestionPageDTO } from '@/dto/public/questions';
import type { RevealView } from '@/lib/reveal/outcome';
import type { PracticeSessionPreview } from '@/components/student/practice-screens';
import type { PracticeQuestionPreview } from '@/components/student/practice-question';
import { topBarTitle } from '@/lib/question-page';
import {
  ErrorView,
  ForbiddenView,
  NotFoundView,
  type NeededRole,
} from '@/components/system/system-views';
import {
  ACADEMIC_GROUP_OPTIONS,
  ACADEMIC_TREE,
  ACADEMIC_TREE_WITH_HIDDEN,
  EXAM_BODIES,
  mockUser,
  PREVIEW_NOW,
  REFERENCE_ID,
  SESSIONS_MANY,
  SESSIONS_ONLY_THIS,
  SUPPORT_CONTACT,
} from './mocks';

export interface PreviewCtx {
  state: string;
  role: Role | 'GUEST';
  lang: Lang;
}

export interface Entry {
  id: string;
  title: string;
  route: string;
  states: readonly string[];
  /** Entries whose output depends on the role control. */
  usesRole?: boolean;
  /** The role the frame uses when none is asked for (default Content Admin); money screens are Admin-only (P2-S8b). */
  defaultRole?: Role;
  render: (c: PreviewCtx) => ReactNode;
}

const offline = (s: string) => s === 'offline';

/** Shared by ADM-02 and OV-01/OV-02: the page, optionally with an overlay open (UI_PAGE_INVENTORY C.2). */
function academicPage(
  { state, role, lang }: PreviewCtx,
  opts: { tree?: typeof ACADEMIC_TREE; preview?: TreePreview } = {},
) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  // The real route authorizes before rendering; a refused role gets the shared 403 (SYS-03).
  if (state === 'forbidden' || !can(user, 'academic.manage')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('academic.manage') as NeededRole} />;
  }
  const status: AcademicStatus =
    state === 'offline' || state === 'loading' || state === 'empty' || state === 'error'
      ? state
      : 'success';
  const offlineOverlay = state === 'offline' && opts.preview?.overlay;
  return (
    <AcademicView
      t={t}
      lang={lang}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      // With an overlay open, the state belongs to the overlay (e.g. ov-02 "loading"), not the page.
      status={opts.preview?.overlay ? (offlineOverlay ? 'offline' : 'success') : status}
      nodes={status === 'empty' ? [] : (opts.tree ?? ACADEMIC_TREE)}
      groupOptions={ACADEMIC_GROUP_OPTIONS}
      referenceId={REFERENCE_ID}
      preview={opts.preview}
    />
  );
}

function bodiesPage({ state, role, lang }: PreviewCtx, preview?: BodiesPreview) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  if (state === 'forbidden' || !can(user, 'academic.manage')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('academic.manage') as NeededRole} />;
  }
  const status: ExamBodiesStatus =
    state === 'offline' || state === 'loading' || state === 'error' ? state : 'success';
  return (
    <ExamBodiesView
      t={t}
      lang={lang}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      status={status}
      bodies={EXAM_BODIES}
      referenceId={REFERENCE_ID}
      preview={preview}
    />
  );
}

/** Shared by ADM-04 and OV-04: the wizard, optionally with a row drawer open. */
function wizardPage(
  { state, role, lang }: PreviewCtx,
  opts: { phase: WizardPhase; clean?: boolean; picked?: boolean; preview?: WizardPreview },
) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  if (state === 'forbidden' || !can(user, 'import.run')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('import.run') as NeededRole} />;
  }
  return (
    <ImportWizardView
      t={t}
      lang={lang}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      phase={opts.phase}
      offline={offline(state)}
      fileName={opts.phase === 'upload' && !opts.picked ? undefined : im.WIZARD_FILE.name}
      fileSizeLabel={im.WIZARD_FILE.sizeLabel}
      alreadyImportedWhen={
        state === 'already-imported' ? formatWhen('2026-12-17T11:30:00Z', lang) : undefined
      }
      fileErrors={lang === 'bn' ? im.WIZARD_FILE_ERRORS : im.WIZARD_FILE_ERRORS_EN}
      progress={opts.phase === 'committing' ? { done: 31, total: 49 } : { done: 18, total: 50 }}
      counts={opts.clean ? im.WIZARD_COUNTS_CLEAN : im.WIZARD_COUNTS}
      attentionRows={
        opts.clean ? [] : state === 'held-decided' ? im.WIZARD_ROWS_DECIDED : im.WIZARD_ROWS
      }
      preview={opts.preview}
      referenceId={REFERENCE_ID}
    />
  );
}

function historyPage({ state, role, lang }: PreviewCtx) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  if (state === 'forbidden' || !can(user, 'import.run')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('import.run') as NeededRole} />;
  }
  const status: ImportHistoryStatus =
    state === 'loading' || state === 'empty' || state === 'error' || state === 'offline'
      ? state
      : 'success';
  return (
    <ImportHistoryView
      t={t}
      lang={lang}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      status={status}
      batches={status === 'empty' ? [] : im.HISTORY_BATCHES}
      referenceId={REFERENCE_ID}
    />
  );
}

/** The staff user for a gallery frame, or the shared 403 page when the role may not open the screen. */
function staffFrame(c: PreviewCtx, action: Action, as?: Role, resource: Resource = {}) {
  const t = getDict(c.lang);
  const { user, displayName } = mockUser(as ?? (c.role === 'GUEST' ? 'CONTENT_ADMIN' : c.role));
  const denied =
    c.state === 'forbidden' || !can(user, action, resource) ? (
      <ForbiddenView t={t} neededRole={neededRoleFor(action, resource) as NeededRole} />
    ) : null;
  return {
    t,
    user,
    shell: { displayName, roles: user.roles },
    nav: visibleNav(user, { includeUnbuilt: true }),
    denied,
  };
}
const listState = (state: string) =>
  state === 'loading' || state === 'empty' || state === 'error' || state === 'offline'
    ? state
    : 'success';

/**
 * ADM-07. 'needs-chapter' shows the filtered list (B.1 criterion 3), 'selected' the bulk bar, 'read-only' what the
 * payments Admin sees (view only, P2-S9a).
 */
function questionListPage(c: PreviewCtx) {
  const { state } = c;
  const f = staffFrame(c, 'question.view', state === 'read-only' ? 'ADMIN' : undefined);
  if (f.denied) return f.denied;
  const needs = state === 'needs-chapter';
  const status: QuestionListStatus = listState(state);
  return (
    <QuestionListView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={status}
      items={
        status === 'empty'
          ? []
          : needs
            ? qm.MOCK_LIST.filter((q) => q.mappingCount === 0)
            : qm.MOCK_LIST
      }
      filters={needs ? { needsChapter: true } : status === 'empty' ? { type: 'CQ' } : {}}
      options={qm.MOCK_FILTER_OPTIONS}
      moreHref={
        status === 'success' && !needs
          ? '/admin/questions?cursor=0190a000-0000-7000-8000-0000000000ff'
          : null
      }
      readOnly={!can(f.user, 'question.edit')}
      canPublish={can(f.user, 'question.publish')}
      preview={state === 'selected' ? { selected: 2 } : {}}
      referenceId={REFERENCE_ID}
    />
  );
}

/** ADM-09 and OV-21..OV-26: the editor, optionally on a tab or with a sheet open. */
function editorPage(
  c: PreviewCtx,
  dto: EditorDTO,
  gallery: EditorGalleryPreview = {},
  fromReports = false,
) {
  const f = staffFrame(c, 'question.edit');
  if (f.denied) return f.denied;
  const status: EditorViewStatus =
    c.state === 'loading' || c.state === 'error' || c.state === 'offline' ? c.state : 'success';
  return (
    <QuestionEditorView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={status}
      dto={status === 'loading' || status === 'error' ? null : dto}
      options={qm.MOCK_FILTER_OPTIONS}
      sources={cm.MOCK_APPEARANCE_SOURCES}
      fromReports={fromReports}
      canPublish={can(f.user, 'question.publish')}
      canManage={can(f.user, 'question.manage')}
      preview={dto.type === 'MCQ' ? { html: cm.MOCK_EDITOR_PREVIEW_HTML, ...gallery } : gallery}
      referenceId={REFERENCE_ID}
    />
  );
}

/** ADM-12 and OV-27. */
function duplicatesPage(c: PreviewCtx, preview?: { panel?: 'merge' | 'variant'; pair?: number }) {
  // 'no-merge' is the Content Editor's view: the "same question" decision needs a Content Admin.
  const f = staffFrame(c, 'question.edit', c.state === 'no-merge' ? 'CONTENT_EDITOR' : undefined);
  if (f.denied) return f.denied;
  const status: DuplicatesStatus = listState(c.state);
  return (
    <DuplicatesView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={status}
      pairs={status === 'empty' ? [] : cm.MOCK_PAIRS}
      openCount={status === 'empty' ? 0 : 7}
      canMerge={can(f.user, 'question.manage')}
      moreHref={
        status === 'success'
          ? '/admin/duplicates?cursor=0190a000-0000-7000-8000-0000000000ff'
          : null
      }
      referenceId={REFERENCE_ID}
      {...(preview ? { preview } : {})}
    />
  );
}

/** ADM-11 and OV-28: Content Admin and Super Admin only. */
function sourcesPage(
  c: PreviewCtx,
  wizard?: Parameters<typeof ExamSourcesView>[0]['preview'],
  form?: Parameters<typeof ExamSourcesView>[0]['galleryForm'],
) {
  const f = staffFrame(c, 'academic.manage');
  if (f.denied) return f.denied;
  const status: SourcesStatus = listState(c.state);
  return (
    <ExamSourcesView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={status}
      rows={status === 'empty' ? [] : cm.MOCK_SOURCE_ROWS}
      filters={c.state === 'filtered' ? { year: 2024, incomplete: true } : {}}
      options={cm.MOCK_SOURCE_OPTIONS}
      moreHref={
        status === 'success'
          ? '/admin/exam-sources?cursor=0190a000-0000-7000-8000-0000000000ff'
          : null
      }
      referenceId={REFERENCE_ID}
      {...(wizard ? { preview: wizard } : {})}
      {...(form ? { galleryForm: form } : {})}
    />
  );
}

/** ADM-14 and its modals OV-34 / OV-35 (P2-S5). `dialog` opens one of the modals on the success list. */
function reportsQueuePage(
  { state, role, lang }: PreviewCtx,
  dialog?: Parameters<typeof ReportsQueueView>[0]['preview'],
) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_EDITOR' : role);
  if (state === 'forbidden' || !can(user, 'report.handle')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('report.handle') as NeededRole} />;
  }
  const status: ReportsQueueStatus =
    state === 'loading' || state === 'empty' || state === 'error' || state === 'offline'
      ? state
      : 'success';
  return (
    <ReportsQueueView
      t={t}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      status={status}
      data={
        status === 'empty' ? { groups: [], nextCursor: null, openCount: 0 } : rm.MOCK_REPORT_GROUPS
      }
      moreHref={status === 'success' ? '/admin/reports?cursor=bW9yZQ' : null}
      canHide={can(user, 'question.hide')}
      canOpen={can(user, 'question.edit')}
      referenceId={REFERENCE_ID}
      preview={dialog}
    />
  );
}

/** ADM-23 Model tests list. */
function modelTestsListPage({ state, role, lang }: PreviewCtx, previewCreate = false) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  if (state === 'forbidden' || !can(user, 'exam.manage')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('exam.manage') as NeededRole} />;
  }
  const status: ModelTestsListStatus =
    state === 'loading' || state === 'empty' || state === 'error' || state === 'offline'
      ? state
      : 'success';
  return (
    <ModelTestsListView
      t={t}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      status={status}
      data={status === 'empty' ? { items: [], nextCursor: null } : mm.MOCK_MT_LIST}
      moreHref={null}
      referenceId={REFERENCE_ID}
      previewCreate={previewCreate}
    />
  );
}

/** ADM-24 editor (+ OV-42 / OV-43 overlays). */
function modelTestEditorPage(
  { state, role, lang }: PreviewCtx,
  overlay?: 'picker' | 'publish',
  extra: {
    picker?: Parameters<typeof ModelTestEditorView>[0]['pickerPreview'];
    publishError?: string;
    clean?: boolean;
  } = {},
) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  if (state === 'forbidden' || !can(user, 'exam.manage')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('exam.manage') as NeededRole} />;
  }
  const status: EditorStatus =
    state === 'loading' || state === 'error' || state === 'offline' ? state : 'success';
  const data =
    state === 'empty'
      ? mm.MOCK_MT_EDITOR_EMPTY
      : state === 'published'
        ? mm.MOCK_MT_EDITOR_PUBLISHED
        : extra.clean
          ? mm.MOCK_MT_EDITOR_CLEAN
          : mm.MOCK_MT_EDITOR;
  return (
    <ModelTestEditorView
      t={t}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      data={data}
      filters={mm.MOCK_PICKER_FILTERS}
      status={status}
      referenceId={REFERENCE_ID}
      {...(overlay ? { overlay } : {})}
      {...(extra.picker ? { pickerPreview: extra.picker } : {})}
      {...(extra.publishError ? { publishError: extra.publishError } : {})}
    />
  );
}

/**
 * P2-S8b admin money screens: Admin and Super Admin (the role control defaults to Admin); every other role, and the
 * `forbidden` state, gets the shared 403 page. Returns the shell inputs, or the page to show instead.
 */
function moneyAdmin({ state, role, lang }: PreviewCtx, action: 'payment.review' | 'plan.manage') {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'ADMIN' : role);
  if (state === 'forbidden' || !can(user, action)) {
    return {
      page: <ForbiddenView t={t} neededRole={neededRoleFor(action) as NeededRole} />,
    } as const;
  }
  return {
    t,
    shell: {
      user: { displayName, roles: user.roles },
      nav: visibleNav(user, { includeUnbuilt: true }),
    },
  } as const;
}

/** ADM-15 Payments queue. */
function paymentsListPage(c: PreviewCtx) {
  const m = moneyAdmin(c, 'payment.review');
  if ('page' in m) return m.page;
  const status: PaymentsListStatus =
    c.state === 'loading' || c.state === 'empty' || c.state === 'error' || c.state === 'offline'
      ? c.state
      : 'success';
  return (
    <PaymentsListView
      t={m.t}
      {...m.shell}
      status={status}
      data={status === 'empty' ? { items: [], nextCursor: null } : pam.MOCK_PAYMENT_LIST}
      filters={{ status: 'PENDING' }}
      moreHref={null}
      referenceId={REFERENCE_ID}
    />
  );
}

/** ADM-16 Payment detail, optionally with one of its overlays (OV-33, OV-36..OV-40) open. */
function paymentDetailPage(
  c: PreviewCtx,
  opts: {
    data?: typeof pam.MOCK_PAYMENT_PENDING;
    overlay?: DetailOverlay;
    error?: string;
    heldId?: string;
    status?: PaymentDetailStatus;
  } = {},
) {
  const m = moneyAdmin(c, 'payment.review');
  if ('page' in m) return m.page;
  const status: PaymentDetailStatus =
    opts.status ??
    (c.state === 'loading' || c.state === 'error' || c.state === 'offline' ? c.state : 'success');
  const data =
    opts.data ??
    (c.state === 'under-paid'
      ? pam.MOCK_PAYMENT_UNDERPAID
      : c.state === 'approved'
        ? pam.MOCK_PAYMENT_APPROVED
        : c.state === 'rejected'
          ? pam.MOCK_PAYMENT_REJECTED
          : pam.MOCK_PAYMENT_PENDING);
  return (
    <PaymentDetailView
      t={m.t}
      {...m.shell}
      status={status}
      data={data}
      referenceId={REFERENCE_ID}
      previewOverlay={opts.overlay ?? null}
      {...(opts.error ? { previewError: opts.error } : {})}
      {...(opts.heldId ? { previewHeldId: opts.heldId } : {})}
    />
  );
}

/** ADM-17 Plans list. */
function plansListPage(c: PreviewCtx) {
  const m = moneyAdmin(c, 'plan.manage');
  if ('page' in m) return m.page;
  const status: PlansListStatus =
    c.state === 'loading' || c.state === 'error' || c.state === 'offline' ? c.state : 'success';
  return (
    <PlansListView
      t={m.t}
      {...m.shell}
      status={status}
      data={pam.MOCK_PLAN_LIST}
      referenceId={REFERENCE_ID}
    />
  );
}

/** ADM-18 Plan editor: edit, new, the Free plan, saved, error. */
function planEditorPage(c: PreviewCtx) {
  const m = moneyAdmin(c, 'plan.manage');
  if ('page' in m) return m.page;
  const status: PlanEditorStatus =
    c.state === 'loading' || c.state === 'error' || c.state === 'offline' ? c.state : 'success';
  const plan =
    c.state === 'new' ? null : c.state === 'free' ? pam.MOCK_PLAN_FREE : pam.MOCK_PLAN_DETAIL;
  return (
    <PlanEditorView
      t={m.t}
      {...m.shell}
      status={status}
      plan={plan}
      referenceId={REFERENCE_ID}
      {...(c.state === 'saved' ? { previewSaved: true } : {})}
      {...(c.state === 'validation'
        ? { previewError: m.t.adminPlans.errors.FIXED_END_IN_PAST }
        : {})}
    />
  );
}

/** ADM-19 Receiving accounts, optionally with the OV-41 drawer open. */
function accountsPage(c: PreviewCtx, drawer?: 'new' | 'edit', error?: string) {
  const m = moneyAdmin(c, 'plan.manage');
  if ('page' in m) return m.page;
  const status: AccountsStatus =
    c.state === 'loading' || c.state === 'empty' || c.state === 'error' || c.state === 'offline'
      ? c.state
      : 'success';
  return (
    <AccountsView
      t={m.t}
      {...m.shell}
      status={status}
      data={status === 'empty' ? { items: [] } : pam.MOCK_ACCOUNTS}
      referenceId={REFERENCE_ID}
      {...(drawer ? { previewDrawer: drawer } : {})}
      {...(error ? { previewError: error } : {})}
    />
  );
}

/** ADM-08: states are the question shapes of the Golden Dataset plus the page states. */
function questionPreviewPage({ state, role, lang }: PreviewCtx) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  if (state === 'forbidden' || !can(user, 'question.edit')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('question.edit') as NeededRole} />;
  }
  const status: QuestionPreviewStatus =
    state === 'loading' || state === 'error' || state === 'offline' ? state : 'success';
  const key = state === 'width-390' ? 'cq' : state;
  const question =
    status === 'loading' || status === 'error' ? null : (qm.MOCK_PREVIEWS[key] ?? qm.MOCK_CQ);
  return (
    <QuestionPreviewView
      t={t}
      lang={lang}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      status={status}
      question={question}
      initialWidth={state === 'width-390' ? '390' : state === 'cq' ? '360' : 'full'}
      referenceId={REFERENCE_ID}
    />
  );
}

/** PUB-07 and its sheets (OV-09, OV-10): the real shell and screen with a fixed reveal state. */
function questionPage(
  page: QuestionPageDTO,
  lang: Lang,
  preview: QuestionScreenPreview,
  practicePreview?: PracticeQuestionPreview,
) {
  const props = toQuestionIslandProps(page);
  return (
    <StudentShell
      copy={studentCopyByLang()}
      lang={lang}
      pathname={`/q/${page.question.publicCode}`}
      title={byLang((t) => topBarTitle(page, t))}
      showBack
      aside={<QuestionAside aside={props.aside} />}
    >
      <QuestionScreen page={props.screen} preview={preview} practicePreview={practicePreview} />
    </StudentShell>
  );
}

/** Shared by ADM-06 and OV-05. */
function reportPage(
  { state, role, lang }: PreviewCtx,
  opts: { batch?: typeof im.REPORT_BATCH; preview?: ReportPreview; archiveOnly?: boolean } = {},
) {
  const t = getDict(lang);
  const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
  if (state === 'forbidden' || !can(user, 'import.run')) {
    return <ForbiddenView t={t} neededRole={neededRoleFor('import.run') as NeededRole} />;
  }
  const status: ImportReportStatus =
    state === 'loading' || state === 'error' || state === 'offline' ? state : 'success';
  const batch =
    opts.batch ??
    (state === 'clean'
      ? im.REPORT_BATCH_CLEAN
      : state === 'rolled-back'
        ? im.REPORT_BATCH_ROLLED_BACK
        : state === 'committing'
          ? im.REPORT_BATCH_COMMITTING
          : im.REPORT_BATCH);
  return (
    <ImportReportView
      t={t}
      lang={lang}
      user={{ displayName, roles: user.roles }}
      nav={visibleNav(user, { includeUnbuilt: true })}
      status={status}
      batch={batch}
      rows={batch === im.REPORT_BATCH_CLEAN ? im.REPORT_COUNTS_CLEAN_ROWS : im.REPORT_ROWS}
      errorCodes={
        batch.counts.byAction.ERROR
          ? [{ code: 'KATEX_PARSE', count: batch.counts.byAction.ERROR }]
          : []
      }
      rollbackPreview={opts.archiveOnly ? im.ROLLBACK_PREVIEW_ARCHIVE_ONLY : im.ROLLBACK_PREVIEW}
      preview={opts.preview}
      referenceId={REFERENCE_ID}
    />
  );
}

const PHY_CH3 = 'phy-ch3';
const IMPACT_312 = {
  status: 'ready',
  impact: { questionCount: 312, descendantCount: 1, sourceCount: 0 },
} as const;

// ───────── P2-S9b: ADM-20, ADM-21, ADM-22, ADM-25, ADM-26 and OV-29..OV-32, OV-44 ─────────

/** ADM-20 Users. */
function usersListPage(c: PreviewCtx) {
  const f = staffFrame(c, 'user.view');
  if (f.denied) return f.denied;
  const status = listState(c.state) as UsersListStatus;
  return (
    <UsersListView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={status}
      data={status === 'empty' ? { items: [], nextCursor: null } : plm.MOCK_USER_LIST}
      filters={{}}
      moreHref={null}
      referenceId={REFERENCE_ID}
    />
  );
}

/** ADM-21 User detail, optionally with OV-31 / OV-32 / OV-33 open. The viewer's role decides which buttons exist. */
function userDetailPage(
  c: PreviewCtx,
  opts: { kind?: plm.UserDetailKind; overlay?: UserOverlay; error?: string; gate?: Action } = {},
) {
  const f = staffFrame(c, opts.gate ?? 'user.view');
  if (f.denied) return f.denied;
  const status: UserDetailStatus =
    c.state === 'loading' || c.state === 'error' || c.state === 'offline' ? c.state : 'success';
  const kind: plm.UserDetailKind =
    opts.kind ??
    (c.state === 'editor' || c.state === 'suspended' || c.state === 'super-admin'
      ? c.state
      : 'student');
  return (
    <UserDetailView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={status}
      data={plm.userDetail(kind, c.role)}
      referenceId={REFERENCE_ID}
      {...(opts.overlay ? { initialOverlay: opts.overlay } : {})}
      {...(opts.error ? { overlayError: opts.error } : {})}
    />
  );
}

/** ADM-22 Notices, optionally with the OV-30 drawer open. */
function noticesAdminPage(
  c: PreviewCtx,
  opts: { drawer?: 'new' | { editId: string }; error?: string } = {},
) {
  const f = staffFrame(c, 'notice.manage');
  if (f.denied) return f.denied;
  const status = listState(c.state) as NoticesStatus;
  return (
    <NoticesAdminView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={opts.drawer ? 'success' : status}
      data={status === 'empty' ? { items: [], nextCursor: null } : plm.MOCK_NOTICES}
      statusFilter={undefined}
      moreHref={null}
      referenceId={REFERENCE_ID}
      {...(opts.drawer ? { initialDrawer: opts.drawer } : {})}
      {...(opts.error ? { drawerError: opts.error } : {})}
    />
  );
}

/** ADM-25 Settings, optionally with the OV-29 confirm open for one key. */
function settingsAdminPage(
  c: PreviewCtx,
  opts: { edit?: { key: SettingKey; draft?: string | boolean; error?: string } } = {},
) {
  const f = staffFrame(c, 'settings.manage');
  if (f.denied) return f.denied;
  const status: SettingsStatus =
    c.state === 'loading' || c.state === 'error' || c.state === 'offline' ? c.state : 'success';
  return (
    <SettingsAdminView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={opts.edit ? 'success' : status}
      data={plm.settingsPage({ storedInvalid: c.state === 'stored-invalid' })}
      referenceId={REFERENCE_ID}
      {...(opts.edit ? { initialEdit: opts.edit } : {})}
    />
  );
}

/** ADM-26 Audit log. 'own' is what a Content Admin sees (their own actions only); the CSV button is Super Admin only. */
function auditPage(c: PreviewCtx) {
  const own = c.state === 'own';
  const f = staffFrame(c, 'audit.view', own ? 'CONTENT_ADMIN' : undefined, { scope: 'own' });
  if (f.denied) return f.denied;
  const status = listState(c.state) as AuditStatus;
  const role = own ? 'CONTENT_ADMIN' : c.role;
  const scope = role === 'CONTENT_ADMIN' ? 'own' : 'all';
  const base = plm.auditList(scope);
  return (
    <AuditView
      t={f.t}
      user={f.shell}
      nav={f.nav}
      status={status}
      data={status === 'empty' ? { ...base, items: [] } : base}
      actors={scope === 'own' ? [] : plm.MOCK_AUDIT_ACTORS}
      filters={{}}
      moreHref={null}
      exportHref={role === 'SUPER_ADMIN' ? '/api/admin/audit/export' : null}
      referenceId={REFERENCE_ID}
    />
  );
}

/** OV-44 Keyboard shortcuts: the dialog open over a bare admin page. */
function shortcutsPage(c: PreviewCtx) {
  const f = staffFrame(c, 'admin.access');
  if (f.denied) return f.denied;
  return (
    <AdminShell t={f.t} user={f.shell} nav={f.nav} currentPath="/admin" shortcutsOpen>
      <h1 className="text-title text-ink desktop:text-display">{f.t.admin.title}</h1>
    </AdminShell>
  );
}

export const ENTRIES: readonly Entry[] = [
  {
    id: 'auth-01',
    title: 'AUTH-01 Sign in',
    route: '/login',
    states: [
      'idle',
      'loading',
      'invalid',
      'suspended',
      'account-not-linked',
      'reset-required',
      'rate-limited',
      'error',
      'offline',
    ],
    render: ({ state, lang }) => (
      <LoginView
        t={getDict(lang)}
        status={(offline(state) ? 'idle' : state) as LoginStatus}
        offline={offline(state)}
        supportContact={SUPPORT_CONTACT}
      />
    ),
  },
  {
    id: 'auth-02',
    title: 'AUTH-02 Sign up',
    route: '/signup',
    states: [
      'idle',
      'loading',
      'invalid',
      'exists',
      'weak-password',
      'rate-limited',
      'error',
      'offline',
    ],
    render: ({ state, lang }) => (
      <SignupView
        t={getDict(lang)}
        status={(offline(state) ? 'idle' : state) as SignupStatus}
        offline={offline(state)}
        fromYear={2026}
      />
    ),
  },
  {
    id: 'auth-03',
    title: 'AUTH-03 Forgot password',
    route: '/forgot-password',
    states: ['idle', 'loading', 'success', 'rate-limited', 'error', 'offline'],
    render: ({ state, lang }) => (
      <ForgotView
        t={getDict(lang)}
        status={(offline(state) ? 'idle' : state) as ForgotStatus}
        offline={offline(state)}
      />
    ),
  },
  {
    id: 'auth-04',
    title: 'AUTH-04 Reset password',
    route: '/reset-password',
    states: [
      'idle',
      'loading',
      'success',
      'expired',
      'mismatch',
      'too-short',
      'too-short-staff',
      'error',
      'offline',
    ],
    render: ({ state, lang }) => (
      <ResetView
        t={getDict(lang)}
        status={(offline(state) ? 'idle' : state) as ResetStatus}
        offline={offline(state)}
        token="preview"
      />
    ),
  },
  {
    id: 'auth-05',
    title: 'AUTH-05 Verify email',
    route: '/verify-email',
    states: ['verifying', 'success', 'expired', 'resent', 'rate-limited', 'offline'],
    render: ({ state, lang }) => (
      <VerifyView t={getDict(lang)} status={state as VerifyStatus} continueHref="/" />
    ),
  },
  {
    id: 'auth-06',
    title: 'AUTH-06 Devices',
    route: '/me/devices',
    states: ['success', 'only-this', 'loading', 'error', 'offline', 'guest'],
    render: ({ state, lang }) => (
      <main className="mx-auto max-w-[640px] px-4 py-6 tablet:py-10">
        <DevicesView
          t={getDict(lang)}
          lang={lang}
          status={(state === 'only-this' ? 'success' : state) as DevicesStatus}
          sessions={state === 'only-this' ? SESSIONS_ONLY_THIS : SESSIONS_MANY}
          now={PREVIEW_NOW}
          referenceId={REFERENCE_ID}
        />
      </main>
    ),
  },
  {
    id: 'ov-06',
    title: 'OV-06 Sign-out confirm',
    route: '/me/devices (dialog)',
    states: ['open'],
    render: ({ lang }) => (
      <main className="mx-auto max-w-[640px] px-4 py-6 tablet:py-10">
        <DevicesView
          t={getDict(lang)}
          lang={lang}
          status="success"
          sessions={SESSIONS_MANY}
          now={PREVIEW_NOW}
          initialPendingId={SESSIONS_MANY[1]?.id}
        />
      </main>
    ),
  },
  {
    id: 'adm-01',
    title: 'ADM-01 Admin home',
    route: '/admin',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['success', 'loading', 'error', 'offline'],
    render: ({ state, role, lang }) => {
      const { user, displayName } = mockUser(role === 'GUEST' ? 'CONTENT_ADMIN' : role);
      // The gallery shows unbuilt links so role differences are visible; production hides them.
      const opts = { includeUnbuilt: true };
      return (
        <AdminHomeView
          t={getDict(lang)}
          user={{ displayName, roles: user.roles }}
          nav={visibleNav(user, opts)}
          status={state as AdminHomeStatus}
          showImport={canStartImport(user, opts)}
          dashboard={
            !can(user, 'question.view')
              ? null
              : !can(user, 'payment.review') && !can(user, 'question.manage')
                ? cm.MOCK_DASHBOARD_EDITOR
                : cm.MOCK_DASHBOARD
          }
          referenceId={REFERENCE_ID}
        />
      );
    },
  },
  {
    id: 'adm-02',
    title: 'ADM-02 Academic structure',
    route: '/admin/academic',
    usesRole: true,
    states: ['success', 'hidden-above', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) =>
      academicPage(c, {
        tree: c.state === 'hidden-above' ? ACADEMIC_TREE_WITH_HIDDEN : ACADEMIC_TREE,
        preview: { expandAll: true },
      }),
  },
  {
    id: 'adm-03',
    title: 'ADM-03 Exam bodies',
    route: '/admin/exam-bodies',
    usesRole: true,
    states: ['success', 'loading', 'error', 'offline', 'forbidden'],
    render: (c) => bodiesPage(c),
  },
  {
    id: 'adm-04',
    title: 'ADM-04 New import',
    route: '/admin/imports/new',
    usesRole: true,
    states: [
      'upload',
      'already-imported',
      'file-error',
      'validating',
      'review',
      'review-clean',
      'committing',
      'committed',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) => {
      const phase: Record<string, WizardPhase> = {
        upload: 'upload',
        'already-imported': 'upload',
        'file-error': 'file-error',
        validating: 'validating',
        review: 'review',
        'review-clean': 'review',
        committing: 'committing',
        committed: 'committed',
        error: 'error',
      };
      return wizardPage(c, {
        phase: phase[c.state] ?? 'upload',
        clean: c.state === 'review-clean',
        picked: c.state === 'already-imported',
      });
    },
  },
  {
    id: 'adm-05',
    title: 'ADM-05 Import history',
    route: '/admin/imports',
    usesRole: true,
    states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => historyPage(c),
  },
  {
    id: 'adm-06',
    title: 'ADM-06 Import report',
    route: '/admin/imports/[batchId]',
    usesRole: true,
    states: [
      'success',
      'clean',
      'rolled-back',
      'committing',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) => reportPage(c),
  },
  {
    id: 'adm-07',
    title: 'ADM-07 Question list',
    route: '/admin/questions',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: [
      'success',
      'selected',
      'needs-chapter',
      'read-only',
      'loading',
      'empty',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) => questionListPage(c),
  },
  {
    id: 'adm-08',
    title: 'ADM-08 Question preview',
    route: '/admin/questions/[publicCode]',
    usesRole: true,
    states: [
      'cq',
      'mcq',
      'multiple-completion',
      'passage',
      'table-svg',
      'printed',
      'width-390',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) => questionPreviewPage(c),
  },
  {
    id: 'adm-09',
    title: 'ADM-09 Question editor',
    route: '/admin/questions/[publicCode]/edit',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['mcq', 'cq', 'from-reports', 'conflict', 'loading', 'error', 'offline', 'forbidden'],
    render: (c) =>
      editorPage(
        c,
        c.state === 'cq' ? cm.MOCK_EDITOR_CQ : cm.MOCK_EDITOR_MCQ,
        c.state === 'conflict' ? { overlay: 'conflict' } : {},
        c.state === 'from-reports',
      ),
  },
  {
    id: 'adm-10',
    title: 'ADM-10 New question',
    route: '/admin/questions/new',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['mcq', 'cq', 'passage', 'error', 'offline', 'forbidden'],
    render: (c) => {
      const f = staffFrame(c, 'question.edit');
      if (f.denied) return f.denied;
      return (
        <NewQuestionView
          t={f.t}
          user={f.shell}
          nav={f.nav}
          options={qm.MOCK_FILTER_OPTIONS}
          offline={c.state === 'offline'}
          preview={{
            kind: c.state === 'cq' ? 'CQ' : 'MCQ',
            ...(c.state === 'passage' ? { passage: 'new' as const } : {}),
            ...(c.state === 'error' ? { error: true } : {}),
          }}
        />
      );
    },
  },
  {
    id: 'adm-11',
    title: 'ADM-11 Exam sources',
    route: '/admin/exam-sources',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: [
      'success',
      'filtered',
      'form-create',
      'form-edit',
      'form-error',
      'loading',
      'empty',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) =>
      c.state === 'form-create'
        ? sourcesPage({ ...c, state: 'success' }, undefined, { mode: 'create' })
        : c.state === 'form-edit'
          ? sourcesPage({ ...c, state: 'success' }, undefined, { mode: 'edit' })
          : c.state === 'form-error'
            ? sourcesPage({ ...c, state: 'success' }, undefined, { mode: 'create', error: true })
            : sourcesPage(c),
  },
  {
    id: 'adm-12',
    title: 'ADM-12 Duplicate review',
    route: '/admin/duplicates',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['success', 'no-merge', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => duplicatesPage(c),
  },
  {
    id: 'adm-13',
    title: 'ADM-13 Bulk actions',
    route: '/admin/bulk-actions',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => {
      const f = staffFrame(c, 'question.edit');
      if (f.denied) return f.denied;
      const status: BulkPageStatus = listState(c.state);
      return (
        <BulkActionsView
          t={f.t}
          user={f.shell}
          nav={f.nav}
          status={status}
          rows={status === 'empty' ? [] : cm.MOCK_BULK_ROWS}
          now={cm.MOCK_BULK_NOW}
          referenceId={REFERENCE_ID}
        />
      );
    },
  },
  {
    id: 'ov-21',
    title: 'OV-21 Save as new version',
    route: '/admin/questions/[publicCode]/edit (dialog)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['open', 'draft'],
    render: (c) =>
      c.state === 'draft'
        ? editorPage(c, cm.MOCK_EDITOR_CQ, { overlay: 'save' })
        : editorPage(c, cm.MOCK_EDITOR_MCQ, { overlay: 'save' }, true),
  },
  {
    id: 'ov-22',
    title: 'OV-22 Answer key is changing',
    route: '/admin/questions/[publicCode]/edit (dialog)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['impact', 'no-impact'],
    render: (c) =>
      editorPage(c, cm.MOCK_EDITOR_MCQ, {
        overlay: 'key',
        keyImpact: c.state === 'no-impact' ? 0 : 4,
      }),
  },
  {
    id: 'ov-23',
    title: 'OV-23 Versions: compare and restore',
    route: '/admin/questions/[publicCode]/edit (dialog)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['diff', 'restore', 'restore-key-change'],
    render: (c) =>
      editorPage(c, cm.MOCK_EDITOR_MCQ, {
        tab: 'versions',
        versions:
          c.state === 'diff'
            ? { diff: { from: 2, diff: cm.MOCK_DIFF } }
            : c.state === 'restore'
              ? { restore: 2 }
              : { restore: 2, keyImpact: 3 },
      }),
  },
  {
    id: 'ov-24',
    title: 'OV-24 Chapter and topic mappings',
    route: '/admin/questions/[publicCode]/edit (tab)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['list', 'none'],
    render: (c) =>
      editorPage(
        c,
        c.state === 'none' ? { ...cm.MOCK_EDITOR_MCQ, mappings: [] } : cm.MOCK_EDITOR_MCQ,
        { tab: 'mappings' },
      ),
  },
  {
    id: 'ov-25',
    title: 'OV-25 Where it appeared',
    route: '/admin/questions/[publicCode]/edit (tab)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['list', 'none'],
    render: (c) =>
      editorPage(
        c,
        c.state === 'none' ? { ...cm.MOCK_EDITOR_MCQ, appearances: [] } : cm.MOCK_EDITOR_MCQ,
        { tab: 'appearances' },
      ),
  },
  {
    id: 'ov-26',
    title: 'OV-26 Variation family',
    route: '/admin/questions/[publicCode]/edit (tab)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['member', 'none'],
    render: (c) =>
      editorPage(
        c,
        c.state === 'none' ? { ...cm.MOCK_EDITOR_MCQ, family: null } : cm.MOCK_EDITOR_MCQ,
        { tab: 'family' },
      ),
  },
  {
    id: 'ov-27',
    title: 'OV-27 Merge or link duplicates',
    route: '/admin/duplicates (dialog)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['merge', 'merge-blocked', 'variant'],
    render: (c) =>
      duplicatesPage(
        { ...c, state: 'success' },
        c.state === 'variant'
          ? { panel: 'variant' }
          : { panel: 'merge', pair: c.state === 'merge-blocked' ? 1 : 0 },
      ),
  },
  {
    id: 'ov-28',
    title: 'OV-28 Create papers for a new year',
    route: '/admin/exam-sources (dialog)',
    usesRole: true,
    defaultRole: 'CONTENT_ADMIN',
    states: ['form', 'preview', 'done', 'error'],
    render: (c) =>
      sourcesPage(
        { ...c, state: 'success' },
        c.state === 'preview'
          ? { step: 'preview', plan: cm.MOCK_WIZARD_PLAN }
          : c.state === 'done'
            ? { step: 'done', created: { ok: true, created: 5, skipped: [] } }
            : { step: 'form', ...(c.state === 'error' ? { error: true } : {}) },
      ),
  },
  {
    id: 'ov-01',
    title: 'OV-01 Academic node drawer',
    route: '/admin/academic (drawer)',
    states: [
      'create-subject',
      'create-chapter',
      'edit-chapter',
      'edit-topic',
      'field-errors',
      'form-error',
      'saving',
      'unsaved-prompt',
      'offline',
    ],
    render: (c) => {
      const create = (kind: 'subject' | 'chapter', parentId: string) =>
        ({ type: 'node', mode: 'create', kind, parentId }) as const;
      const base: TreePreview = { expandAll: true };
      switch (c.state) {
        case 'create-chapter':
          return academicPage(c, { preview: { ...base, overlay: create('chapter', 'phy-p2') } });
        case 'edit-chapter':
          return academicPage(c, {
            preview: {
              ...base,
              overlay: { type: 'node', mode: 'edit', id: 'phy-ch3' },
              drawerErrors: { freePreviewPercent: getDict(c.lang).academic.dialogs.errInvalid },
            },
          });
        case 'edit-topic':
          return academicPage(c, {
            preview: { ...base, overlay: { type: 'node', mode: 'edit', id: 'phy-ch3-t1' } },
          });
        case 'field-errors':
          return academicPage(c, {
            preview: {
              ...base,
              overlay: create('subject', 'cur-2013'),
              drawerErrors: {
                nameBn: getDict(c.lang).academic.dialogs.errRequired,
                slug: getDict(c.lang).academic.dialogs.errSlugTaken,
              },
            },
          });
        case 'form-error':
          return academicPage(c, {
            preview: {
              ...base,
              overlay: create('subject', 'cur-2013'),
              drawerFormError: getDict(c.lang).academic.dialogs.errGeneric,
            },
          });
        case 'saving':
          return academicPage(c, {
            preview: {
              ...base,
              overlay: { type: 'node', mode: 'edit', id: 'phy-ch3' },
              drawerSaving: true,
            },
          });
        case 'unsaved-prompt':
          return academicPage(c, {
            preview: {
              ...base,
              overlay: { type: 'node', mode: 'edit', id: 'phy-ch3' },
              drawerConfirmClose: true,
            },
          });
        default:
          return academicPage(c, { preview: { ...base, overlay: create('subject', 'cur-2013') } });
      }
    },
  },
  {
    id: 'ov-02',
    title: 'OV-02 Archive impact',
    route: '/admin/academic (modal)',
    states: ['impact', 'no-impact', 'loading', 'error', 'offline'],
    render: (c) => {
      const impact =
        c.state === 'loading'
          ? ({ status: 'loading' } as const)
          : c.state === 'error'
            ? ({ status: 'error' } as const)
            : c.state === 'no-impact'
              ? ({
                  status: 'ready',
                  impact: { questionCount: 0, descendantCount: 0, sourceCount: 0 },
                } as const)
              : IMPACT_312;
      return academicPage(c, {
        preview: { expandAll: true, overlay: { type: 'archive', id: PHY_CH3 }, impact },
      });
    },
  },
  {
    id: 'ov-03',
    title: 'OV-03 Exam body drawer',
    route: '/admin/exam-bodies (drawer)',
    states: ['create', 'edit', 'field-errors', 'saving', 'offline'],
    render: (c) => {
      const d = getDict(c.lang).academic.dialogs;
      switch (c.state) {
        case 'edit':
          return bodiesPage(c, { overlay: { type: 'form', mode: 'edit', id: 'b-dha' } });
        case 'field-errors':
          return bodiesPage(c, {
            overlay: { type: 'form', mode: 'create' },
            drawerErrors: { nameEn: d.errRequired, code: d.errCodeTaken },
          });
        case 'saving':
          return bodiesPage(c, {
            overlay: { type: 'form', mode: 'edit', id: 'b-dha' },
            drawerSaving: true,
          });
        default:
          return bodiesPage(c, { overlay: { type: 'form', mode: 'create' } });
      }
    },
  },
  {
    id: 'ov-04',
    title: 'OV-04 Import row drawer',
    route: '/admin/imports/new (drawer)',
    states: ['duplicate', 'decided', 'reason-needed', 'saving', 'error-row', 'loading', 'offline'],
    render: (c) => {
      const openRowId = c.state === 'error-row' ? 'row-14' : 'row-27';
      const preview: WizardPreview = { openRowId };
      if (c.state === 'reason-needed') {
        preview.drawerDecision = 'DIFFERENT';
        preview.drawerReasonError = true;
      }
      if (c.state === 'saving') preview.drawerSaving = true;
      if (c.state === 'loading') preview.drawerLoading = true;
      return wizardPage(c, { phase: 'review', preview });
    },
  },
  {
    id: 'ov-05',
    title: 'OV-05 Rollback preview',
    route: '/admin/imports/[batchId] (modal)',
    states: [
      'preview',
      'name-typed',
      'archive-only',
      'loading',
      'error',
      'working',
      'done',
      'offline',
    ],
    render: (c) => {
      const status =
        c.state === 'loading' || c.state === 'error' || c.state === 'working' || c.state === 'done'
          ? c.state
          : 'ready';
      return reportPage(c, {
        archiveOnly: c.state === 'archive-only',
        preview: {
          rollback: {
            status,
            typed:
              c.state === 'name-typed' || c.state === 'working'
                ? im.REPORT_BATCH.fileName
                : undefined,
          },
        },
      });
    },
  },
  {
    id: 'pub-01',
    title: 'PUB-01 Home',
    route: '/',
    states: [
      'guest',
      'signed-in',
      'no-boards',
      'recent',
      'strips-loading',
      'strips-error',
      'goal-met',
    ],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/">
        <HomeScreen
          boards={state === 'no-boards' ? [] : sm.MOCK_BOARDS}
          preview={{
            signedIn: state !== 'guest' && state !== 'no-boards' && state !== 'recent',
            recent: state === 'recent' ? sm.MOCK_RECENT : [],
            strips:
              state === 'strips-loading'
                ? { kind: 'loading' }
                : state === 'strips-error'
                  ? { kind: 'error' }
                  : {
                      kind: 'ready',
                      data:
                        state === 'goal-met'
                          ? { ...sm.MOCK_HOME_STRIPS, goal: { answered: 30, goal: 30, met: true } }
                          : sm.MOCK_HOME_STRIPS,
                    },
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'pub-02',
    title: 'PUB-02 Board chooser',
    route: '/board',
    states: ['success', 'recent'],
    render: ({ state, lang }) => (
      <BoardChooserPageView
        data={sm.MOCK_BOARD_CHOOSER}
        jsonLd={null}
        recent={state === 'recent' ? sm.MOCK_RECENT : []}
        fixture={{ lang, pathname: '/board' }}
      />
    ),
  },
  {
    id: 'pub-03',
    title: 'PUB-03 Board year list',
    route: '/board/[body]',
    states: ['success', 'empty'],
    render: ({ state, lang }) => (
      <BoardYearsPageView
        data={state === 'empty' ? { ...sm.MOCK_BOARD_YEARS, items: [] } : sm.MOCK_BOARD_YEARS}
        jsonLd={null}
        fixture={{ lang, pathname: '/board/dhaka' }}
      />
    ),
  },
  {
    id: 'pub-04',
    title: 'PUB-04 Board subject list',
    route: '/board/[body]/[year]',
    states: ['success', 'empty'],
    render: ({ state, lang }) => (
      <BoardSubjectsPageView
        data={state === 'empty' ? { ...sm.MOCK_BOARD_SUBJECTS, items: [] } : sm.MOCK_BOARD_SUBJECTS}
        jsonLd={null}
        fixture={{ lang, pathname: '/board/dhaka/2025' }}
      />
    ),
  },
  {
    id: 'pub-05',
    title: 'PUB-05 Board paper chooser',
    route: '/board/[body]/[year]/[subject]',
    states: ['success', 'single-paper'],
    render: ({ state, lang }) => (
      <BoardPapersPageView
        data={state === 'single-paper' ? sm.MOCK_BOARD_PAPERS_SINGLE : sm.MOCK_BOARD_PAPERS}
        jsonLd={null}
        fixture={{ lang, pathname: '/board/dhaka/2025/physics' }}
      />
    ),
  },
  {
    id: 'pub-08',
    title: 'PUB-08 HSC subjects',
    route: '/hsc',
    states: ['success'],
    render: ({ lang }) => (
      <HscSubjectsPageView
        data={sm.MOCK_HSC_SUBJECTS}
        jsonLd={null}
        fixture={{ lang, pathname: '/hsc' }}
      />
    ),
  },
  {
    id: 'pub-09',
    title: 'PUB-09 HSC subject (papers)',
    route: '/hsc/[subject]',
    states: ['success', 'single-paper'],
    render: ({ state, lang }) => (
      <HscPapersPageView
        data={state === 'single-paper' ? sm.MOCK_HSC_PAPERS_SINGLE : sm.MOCK_HSC_PAPERS}
        jsonLd={null}
        fixture={{ lang, pathname: '/hsc/chemistry' }}
      />
    ),
  },
  {
    id: 'pub-10',
    title: 'PUB-10 HSC paper (chapters)',
    route: '/hsc/[subject]/[paper]',
    states: ['success'],
    render: ({ lang }) => (
      <HscChaptersPageView
        data={sm.MOCK_HSC_CHAPTERS}
        jsonLd={null}
        fixture={{ lang, pathname: '/hsc/physics/1st-paper' }}
      />
    ),
  },
  {
    id: 'pub-11',
    title: 'PUB-11 HSC chapter page',
    route: '/hsc/[subject]/[paper]/[chapter]',
    states: ['success', 'locked', 'empty', 'loading-more', 'more-error'],
    render: ({ state, lang }) => (
      <HscChapterPageView
        key={state}
        page={
          state === 'empty'
            ? sm.MOCK_HSC_CHAPTER_EMPTY
            : state === 'locked'
              ? sm.MOCK_HSC_CHAPTER_LOCKED
              : sm.MOCK_HSC_CHAPTER
        }
        jsonLd={null}
        preview={{
          loadingMore: state === 'loading-more',
          moreFailed: state === 'more-error',
          personal: state === 'status-dots' ? sm.MOCK_PERSONAL : { phase: 'guest' },
        }}
        fixture={{ lang, pathname: '/hsc/physics/1st-paper/dynamics' }}
      />
    ),
  },
  {
    id: 'pub-12',
    title: 'PUB-12 HSC topic page',
    route: '/hsc/[subject]/[paper]/[chapter]/[topic]',
    states: ['success', 'empty'],
    render: ({ state, lang }) => (
      <HscChapterPageView
        key={state}
        page={state === 'empty' ? sm.MOCK_HSC_TOPIC_EMPTY : sm.MOCK_HSC_TOPIC}
        jsonLd={null}
        preview={{}}
        fixture={{ lang, pathname: '/hsc/physics/1st-paper/dynamics/projectile' }}
      />
    ),
  },
  {
    id: 'pub-13',
    title: 'PUB-13 Search results',
    route: '/search',
    states: [
      'signed-in',
      'guest',
      'start',
      'loading',
      'empty',
      'too-short',
      'needs-scope',
      'rate-limited',
      'error',
      'offline',
    ],
    render: ({ state, lang }) => {
      const base = { q: 'নিউটনের সূত্র', subject: 'physics', type: 'mcq' as const, yearFrom: 2018 };
      const fixed: Record<string, SearchPreview> = {
        'signed-in': {
          status: 'ok',
          items: sm.MOCK_SEARCH_ITEMS,
          nextCursor: 'next',
          total: { n: 46, capped: false },
        },
        guest: { status: 'ok', items: sm.MOCK_SEARCH_ITEMS, nextCursor: 'next', total: null },
        start: { status: 'idle' },
        loading: { status: 'loading' },
        empty: { status: 'ok', items: [], nextCursor: null, total: { n: 0, capped: false } },
        'too-short': { status: 'code', code: 'NO_LETTERS' },
        'needs-scope': { status: 'code', code: 'NEEDS_SCOPE' },
        'rate-limited': { status: 'rateLimited' },
        error: { status: 'error' },
        offline: { status: 'offline' },
      };
      const params =
        state === 'start'
          ? {}
          : state === 'needs-scope'
            ? { q: 'pH' }
            : state === 'too-short'
              ? { q: '১২৩' }
              : base;
      return (
        <SearchPageView
          key={state}
          params={params}
          facets={sm.MOCK_SEARCH_FACETS}
          signedIn={state === 'signed-in'}
          preview={fixed[state] ?? fixed['signed-in']}
          fixture={{ lang, pathname: '/search' }}
        />
      );
    },
  },
  {
    id: 'ov-07',
    title: 'OV-07 Search overlay',
    route: '(top bar, every student page)',
    states: ['open', 'offline'],
    render: ({ state, lang }) => (
      <HscChapterPageView
        page={sm.MOCK_HSC_CHAPTER}
        jsonLd={null}
        preview={{}}
        searchPreview={{
          open: true,
          recent: sm.MOCK_RECENT_SEARCHES,
          offline: state === 'offline',
        }}
        fixture={{ lang, pathname: '/hsc/physics/1st-paper/dynamics' }}
      />
    ),
  },
  {
    id: 'ov-08',
    title: 'OV-08 Search filters',
    route: '/search (sheet), PUB-11 (sheet)',
    states: ['search', 'chapter'],
    render: ({ state, lang }) =>
      state === 'chapter' ? (
        <HscChapterPageView
          page={sm.MOCK_HSC_CHAPTER}
          jsonLd={null}
          preview={{ searchOpen: true }}
          fixture={{ lang, pathname: '/hsc/physics/1st-paper/dynamics' }}
        />
      ) : (
        <SearchPageView
          params={{ q: 'নিউটনের সূত্র', subject: 'physics', paper: '1st-paper', chapter: 'dynamics' }}
          facets={sm.MOCK_SEARCH_FACETS}
          signedIn
          preview={{ status: 'ok', items: sm.MOCK_SEARCH_ITEMS, filtersOpen: true, total: null }}
          fixture={{ lang, pathname: '/search' }}
        />
      ),
  },
  {
    id: 'pub-15',
    title: 'PUB-15 About',
    route: '/about',
    states: ['success'],
    render: ({ lang }) => <AboutPageView fixture={{ lang, pathname: '/about' }} />,
  },
  {
    id: 'pub-06',
    title: 'PUB-06 Board paper page',
    route: '/board/[body]/[year]/[subject]/[paper]/[section]',
    states: [
      'mcq',
      'cq',
      'single-paper',
      'empty-section',
      'loading-more',
      'more-error',
      'status-dots',
    ],
    render: ({ state, lang }) => {
      const page =
        state === 'cq'
          ? sm.MOCK_PAPER_CQ
          : state === 'single-paper'
            ? sm.MOCK_PAPER_SINGLE
            : state === 'empty-section'
              ? sm.MOCK_PAPER_EMPTY
              : sm.MOCK_PAPER_PAGE;
      return (
        <BoardPaperPageView
          // a fresh provider per state (the gallery reuses the tree between states)
          key={state}
          page={page}
          jsonLd={null}
          preview={{ loadingMore: state === 'loading-more', moreFailed: state === 'more-error' }}
          fixture={{ lang, pathname: '/board/dhaka/2025/physics/1st-paper/mcq' }}
        />
      );
    },
  },
  {
    id: 'pub-07',
    title: 'PUB-07 Question page',
    route: '/q/[publicCode]',
    states: [
      'mcq',
      'mcq-revealed',
      'multiple-completion',
      'passage',
      'cq',
      'cq-revealed',
      'loading',
      'in-exam',
      'rate-limited',
      'changed',
      'error',
      'offline',
    ],
    render: ({ state, lang }) => {
      const cq = state.startsWith('cq');
      const page =
        state === 'passage'
          ? sm.PAGE_PASSAGE
          : state === 'multiple-completion'
            ? sm.PAGE_MULTIPLE_COMPLETION
            : cq
              ? sm.PAGE_CQ
              : sm.PAGE_MCQ;
      const fixed: Record<string, RevealView> = {
        'mcq-revealed': { kind: 'revealed', data: sm.REVEAL_MCQ },
        'cq-revealed': { kind: 'revealed', data: sm.REVEAL_CQ },
        loading: { kind: 'loading' },
        'in-exam': { kind: 'in-exam' },
        'rate-limited': { kind: 'rate-limited' },
        changed: { kind: 'changed' },
        error: { kind: 'error' },
      };
      return questionPage(page, lang, {
        view: fixed[state] ?? { kind: 'idle' },
        cqOpen: state === 'cq-revealed' ? ['KA', 'GA'] : [],
        offline: state === 'offline',
      });
    },
  },
  {
    id: 'pub-07-check',
    title: 'PUB-07 Question page, signed in (চেক করো)',
    route: '/q/[publicCode]',
    states: ['idle', 'selected', 'checked-wrong', 'checked-correct', 'offline'],
    render: ({ state, lang }) => {
      const fixed: Record<string, PracticeQuestionPreview> = {
        idle: { view: { kind: 'idle' } },
        selected: { view: { kind: 'idle' }, selected: 2 },
        'checked-wrong': {
          view: { kind: 'checked', data: sm.practiceResult(1) },
          selected: 1,
        },
        'checked-correct': {
          view: { kind: 'checked', data: sm.practiceResult(sm.practiceResult(1).correctPosition) },
          selected: sm.practiceResult(1).correctPosition,
        },
        offline: { view: { kind: 'idle' }, selected: 2, offline: true },
      };
      return questionPage(
        sm.PAGE_MCQ,
        lang,
        { view: { kind: 'idle' } },
        fixed[state] ?? fixed.idle,
      );
    },
  },
  {
    id: 'ov-09',
    title: 'OV-09 Guest limit reached',
    route: '/q/[publicCode] (sheet)',
    states: ['open'],
    render: ({ lang }) => questionPage(sm.PAGE_MCQ, lang, { view: { kind: 'guest-limit' } }),
  },
  {
    id: 'pub-14',
    title: 'PUB-14 Pricing',
    route: '/pricing',
    states: ['success', 'empty', 'loading', 'offline', 'error', 'guest-sheet'],
    render: ({ state, lang }) => (
      <PricingPageView
        key={state}
        data={state === 'empty' ? pm.MOCK_PRICING_EMPTY : pm.MOCK_PRICING}
        fixture={{ lang, pathname: '/pricing' }}
        preview={{
          state:
            state === 'loading' || state === 'offline' || state === 'error' ? state : undefined,
          signedIn: state !== 'guest-sheet',
          sheet: state === 'guest-sheet',
        }}
      />
    ),
  },
  {
    id: 'stu-16',
    title: 'STU-16 Premium checkout (bKash)',
    route: '/premium/[planCode]',
    states: [
      'form',
      'unverified',
      'no-account',
      'unavailable',
      'done',
      'field-errors',
      'duplicate',
      'pending-cap',
      'rate-limited',
      'first-time-used',
      'first-time-pending',
      'first-time-refused',
      'submitting',
      'offline',
      'loading',
    ],
    render: ({ state, lang }) => (
      <StudentShell
        copy={studentCopyByLang()}
        lang={lang}
        pathname="/premium/STUDENT_PREMIUM_6M"
        showBack
      >
        <CheckoutScreen
          key={state}
          data={
            state === 'unavailable' || state === 'first-time-used' || state === 'first-time-pending'
              ? null
              : state === 'unverified'
                ? pm.MOCK_CHECKOUT_UNVERIFIED
                : state === 'no-account'
                  ? pm.MOCK_CHECKOUT_NO_ACCOUNT
                  : pm.MOCK_CHECKOUT
          }
          preview={{
            state:
              state === 'done' ||
              state === 'field-errors' ||
              state === 'duplicate' ||
              state === 'pending-cap' ||
              state === 'rate-limited' ||
              state === 'submitting' ||
              state === 'offline' ||
              state === 'loading'
                ? state
                : state === 'first-time-refused'
                  ? 'first-time'
                  : undefined,
            sheet: state === 'unverified',
          }}
          blocked={
            state === 'first-time-used' ? 'used' : state === 'first-time-pending' ? 'pending' : null
          }
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-17',
    title: 'STU-17 Payment history',
    route: '/me/payments',
    states: ['populated', 'empty', 'loading', 'offline', 'error'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/payments" showBack>
        <PaymentsView
          key={state}
          data={state === 'empty' ? { items: [], nextCursor: null } : pm.MOCK_PAYMENTS}
          preview={{
            state:
              state === 'loading' || state === 'offline' || state === 'error' ? state : undefined,
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'ov-12',
    title: 'OV-12 Plan limit / upgrade',
    route: '(sheet)',
    states: ['bookmarks', 'exams', 'mistakes', 'model-test', 'practice-checks', 'cq-answers'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/exams">
        <PlanLimitSheet
          key={state}
          body={
            pm.MOCK_LIMITS[
              (state in pm.MOCK_LIMITS ? state : 'bookmarks') as keyof typeof pm.MOCK_LIMITS
            ]
          }
          lang={lang}
          c={studentCopy(getDict(lang))}
        />
      </StudentShell>
    ),
  },
  {
    id: 'ov-13',
    title: 'OV-13 Verify email',
    route: '(sheet)',
    states: ['open', 'sent', 'rate-limited', 'failed', 'offline'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/premium/STUDENT_PREMIUM_6M">
        <VerifyEmailSheet
          key={state}
          initial={
            (state === 'sent' || state === 'rate-limited' || state === 'failed'
              ? state
              : 'idle') as VerifyPhase
          }
        />
      </StudentShell>
    ),
  },
  {
    id: 'ov-10',
    title: 'OV-10 Login prompt (CQ answer)',
    route: '/q/[publicCode] (sheet)',
    states: ['open'],
    render: ({ lang }) => questionPage(sm.PAGE_CQ, lang, { view: { kind: 'login-required' } }),
  },
  {
    id: 'stu-01',
    title: 'STU-01 Practice hub',
    route: '/practice',
    states: ['signed-in', 'guest', 'guest-login-sheet', 'empty'],
    render: ({ state, lang }) => (
      <PracticeHubPageView
        key={state}
        data={
          state === 'signed-in'
            ? sm.MOCK_PRACTICE_HUB
            : state === 'empty'
              ? sm.MOCK_PRACTICE_HUB_EMPTY
              : sm.MOCK_PRACTICE_HUB_GUEST
        }
        previewSheet={state === 'guest-login-sheet'}
        fixture={{ lang, pathname: '/practice' }}
      />
    ),
  },
  {
    id: 'stu-02',
    title: 'STU-02 Practice session',
    route: '/practice/session',
    states: [
      'question',
      'checked-wrong',
      'cq',
      'summary',
      'loading',
      'empty',
      'guest-limit',
      'rate-limited',
      'error',
    ],
    render: ({ state, lang }) => {
      const data = sm.MOCK_PRACTICE_SESSION;
      const first = data.items[0]?.question.publicCode ?? '';
      const fixed: Record<string, PracticeSessionPreview> = {
        question: { view: { kind: 'ready', data } },
        'checked-wrong': {
          view: { kind: 'ready', data },
          results: { [first]: { selected: 1, result: sm.practiceResult(1) } },
        },
        cq: { view: { kind: 'ready', data }, index: 2 },
        summary: {
          view: { kind: 'ready', data },
          finished: true,
          results: { [first]: { selected: 1, result: sm.practiceResult(1) } },
        },
        loading: { view: { kind: 'loading' } },
        empty: { view: { kind: 'empty', data: { ...data, items: [] } } },
        'guest-limit': { view: { kind: 'guest-limit' } },
        'rate-limited': { view: { kind: 'rate-limited' } },
        error: { view: { kind: 'error', referenceId: REFERENCE_ID } },
      };
      return (
        <PracticeSessionPageView
          key={state}
          source={sm.MOCK_PRACTICE_SOURCE}
          seed={data.seed}
          signedIn={state !== 'guest-limit'}
          guestQuestionsPerDay={10}
          preview={fixed[state] ?? fixed.question}
          fixture={{ lang, pathname: '/practice/session' }}
        />
      );
    },
  },
  {
    id: 'stu-03',
    title: 'STU-03 Exams hub',
    route: '/exams',
    states: ['populated', 'empty', 'guest', 'loading', 'error'],
    render: ({ state, lang }) => (
      <StudentShell
        copy={studentCopyByLang()}
        lang={lang}
        pathname="/exams"
        title={byLang((t) => t.student.exams.title)}
      >
        <ExamsHubScreen
          key={state}
          signedIn={state !== 'guest'}
          preview={
            state === 'populated'
              ? em.MOCK_HUB
              : state === 'empty'
                ? em.MOCK_HUB_EMPTY
                : state === 'loading' || state === 'error'
                  ? state
                  : undefined
          }
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-04',
    title: 'STU-04 Custom exam builder',
    route: '/exams/new',
    states: ['idle', 'start-sheet'],
    render: ({ state, lang }) => (
      <StudentShell
        copy={studentCopyByLang()}
        lang={lang}
        pathname="/exams/new"
        showBack
        title={byLang((t) => t.student.exams.builder.title)}
      >
        <ExamBuilderScreen
          key={state}
          hub={sm.MOCK_PRACTICE_HUB}
          previewState={{ sheet: state === 'start-sheet' }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-05',
    title: 'STU-05 Exam intro',
    route: '/exams/[examId]',
    states: ['ready', 'resume', 'model', 'model-not-yet', 'model-closed', 'model-used'],
    render: ({ state, lang }) => (
      <StudentShell
        copy={studentCopyByLang()}
        lang={lang}
        pathname="/exams/x"
        showBack
        title={byLang((t) => t.student.exams.title)}
      >
        <ExamIntroScreen
          key={state}
          intro={
            state === 'resume'
              ? { ...em.MOCK_INTRO, openAttemptId: em.MOCK_ATTEMPT_ID }
              : state === 'model'
                ? em.MOCK_INTRO_MODEL
                : state === 'model-not-yet'
                  ? { ...em.MOCK_INTRO_MODEL, availability: 'NOT_YET' }
                  : state === 'model-closed'
                    ? { ...em.MOCK_INTRO_MODEL, availability: 'CLOSED' }
                    : state === 'model-used'
                      ? { ...em.MOCK_INTRO_MODEL, availability: 'ATTEMPTS_USED', attemptsUsed: 1 }
                      : em.MOCK_INTRO
          }
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-06',
    title: 'STU-06 Live exam (OV-15…OV-18)',
    route: '/exams/attempt/[attemptId]',
    states: [
      'question',
      'answered-marked',
      'timer-low',
      'offline',
      'grid',
      'submit-confirm',
      'leave-confirm',
      'device-switch',
      'superseded',
      'ranked',
      'no-storage',
      'loading',
      'error',
    ],
    render: ({ state, lang }) => {
      const base = { view: 'run' as const, attempt: em.MOCK_ATTEMPT };
      const fixed: Record<string, LivePreview> = {
        question: base,
        'answered-marked': { ...base, index: 2, marked: [em.MOCK_ATTEMPT.items[2]?.itemId ?? ''] },
        'timer-low': { ...base, left: 245 },
        offline: { ...base, offline: true },
        grid: { ...base, sheet: 'grid', marked: [em.MOCK_ATTEMPT.items[1]?.itemId ?? ''] },
        'submit-confirm': { ...base, sheet: 'submit' },
        'leave-confirm': { ...base, sheet: 'leave' },
        'device-switch': { view: 'run', attempt: em.MOCK_ATTEMPT_OTHER_DEVICE },
        superseded: { view: 'superseded', attempt: em.MOCK_ATTEMPT },
        ranked: { view: 'run', attempt: em.MOCK_ATTEMPT_RANKED },
        'no-storage': { ...base, noStorage: true },
        loading: { view: 'loading', attempt: em.MOCK_ATTEMPT },
        error: { view: 'error', attempt: em.MOCK_ATTEMPT },
      };
      return (
        <LiveExamPageView
          key={state}
          attemptId={em.MOCK_ATTEMPT_ID}
          lang={lang}
          preview={fixed[state] ?? base}
        />
      );
    },
  },
  {
    id: 'stu-07',
    title: 'STU-07 Exam result',
    route: '/exams/attempt/[attemptId]/result',
    states: ['ready', 'empty', 'late-sync', 'waiting', 'running', 'loading', 'error'],
    render: ({ state, lang }) => {
      const r = em.MOCK_RESULT;
      const fixed = {
        ready: r,
        empty: {
          ...r,
          status: 'EXPIRED_EMPTY' as const,
          scoreTotal: 0,
          correctCount: 0,
          wrongCount: 0,
          unansweredCount: 25,
          negativeTotal: 0,
          chapters: [],
        },
        'late-sync': { ...r, lateSyncApplied: true, mayUpdate: true },
        waiting: {
          state: 'WAITING' as const,
          attemptId: r.attemptId,
          examTitle: r.examTitle,
          releaseAt: '2026-03-14T04:00:00.000Z',
        },
        running: 'running' as const,
        loading: 'loading' as const,
        error: 'error' as const,
      };
      return (
        <StudentShell
          copy={studentCopyByLang()}
          lang={lang}
          pathname="/exams/attempt/x/result"
          title={byLang((t) => t.student.exams.result.title)}
        >
          <ExamResultScreen
            key={state}
            attemptId={r.attemptId}
            preview={fixed[state as keyof typeof fixed] ?? r}
          />
        </StudentShell>
      );
    },
  },
  {
    id: 'stu-08',
    title: 'STU-08 Exam review',
    route: '/exams/attempt/[attemptId]/review',
    states: ['all', 'wrong-only', 'empty-wrong', 'waiting', 'loading', 'error'],
    render: ({ state, lang }) => {
      const page =
        state === 'empty-wrong'
          ? { ...em.MOCK_REVIEW, items: em.MOCK_REVIEW.items.slice(0, 1) }
          : em.MOCK_REVIEW;
      const preview =
        state === 'waiting' || state === 'loading' || state === 'error' ? state : { page };
      return (
        <StudentShell
          copy={studentCopyByLang()}
          lang={lang}
          pathname="/exams/attempt/x/review"
          showBack
          title={byLang((t) => t.student.exams.review.title)}
        >
          <ExamReviewScreen
            key={state}
            attemptId={em.MOCK_ATTEMPT_ID}
            initialFilter={state === 'wrong-only' || state === 'empty-wrong' ? 'wrong' : 'all'}
            preview={preview}
          />
        </StudentShell>
      );
    },
  },
  {
    id: 'stu-11',
    title: 'STU-11 My Mistakes',
    route: '/me/mistakes',
    states: ['populated', 'undo-toast', 'empty', 'filtered-empty', 'offline', 'error'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/mistakes">
        <PersonalListView
          key={state}
          kind="mistakes"
          initial={
            state === 'empty' || state === 'filtered-empty'
              ? { ...sm.MOCK_MISTAKES, items: [], count: 0, nextCursor: null }
              : sm.MOCK_MISTAKES
          }
          subject={state === 'filtered-empty' ? 'biology' : undefined}
          now="2026-03-12T09:00:00.000Z"
          preview={{
            state: state === 'offline' || state === 'error' ? state : undefined,
            toast: state === 'undo-toast',
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-12',
    title: 'STU-12 Bookmarks',
    route: '/me/bookmarks',
    states: ['populated', 'at-limit', 'empty', 'offline', 'error'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/bookmarks">
        <PersonalListView
          key={state}
          kind="bookmarks"
          initial={
            state === 'empty'
              ? { ...sm.MOCK_BOOKMARKS, items: [], count: 0, nextCursor: null }
              : state === 'at-limit'
                ? { ...sm.MOCK_BOOKMARKS, count: 200 }
                : sm.MOCK_BOOKMARKS
          }
          now="2026-03-12T09:00:00.000Z"
          preview={{ state: state === 'offline' || state === 'error' ? state : undefined }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-15',
    title: 'STU-15 Settings',
    route: '/me/settings',
    states: ['idle', 'saved', 'invalid', 'error', 'offline'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/settings">
        <SettingsView
          key={state}
          values={{ displayName: 'রহিম উদ্দিন', hscYear: 2026, dailyGoal: 30, uiLanguage: 'BN' }}
          preview={{
            state: state === 'idle' || state === 'offline' ? 'idle' : (state as 'saved'),
            offline: state === 'offline',
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'ov-20',
    title: 'OV-20 Delete account request',
    route: '/me/settings (modal)',
    states: ['open', 'failed'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/settings">
        <SettingsView
          key={state}
          values={{ displayName: 'রহিম উদ্দিন', hscYear: 2026, dailyGoal: 30, uiLanguage: 'BN' }}
          preview={{ deleteOpen: true, deleteFailed: state === 'failed' }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-09',
    title: 'STU-09 Me hub / dashboard',
    route: '/me',
    states: ['populated', 'new-student', 'loading', 'offline', 'error'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me">
        <MeView
          key={state}
          data={state === 'new-student' ? dm.MOCK_ME_EMPTY : dm.MOCK_ME}
          preview={{
            state:
              state === 'loading' || state === 'offline' || state === 'error' ? state : undefined,
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-10',
    title: 'STU-10 Subject progress',
    route: '/me/progress/[subject]',
    states: ['populated', 'empty', 'loading', 'offline', 'error'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/progress/physics">
        <ProgressView
          key={state}
          data={state === 'empty' ? dm.MOCK_PROGRESS_EMPTY : dm.MOCK_PROGRESS}
          preview={{
            state:
              state === 'loading' || state === 'offline' || state === 'error' ? state : undefined,
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-14',
    title: 'STU-14 Notices',
    route: '/me/notices',
    states: ['populated', 'expanded', 'empty', 'loading', 'offline', 'error'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/notices">
        <NoticesView
          key={state}
          data={state === 'empty' ? { items: [], unread: 0 } : dm.MOCK_NOTICES}
          preview={{
            state:
              state === 'loading' || state === 'offline' || state === 'error' ? state : undefined,
            open: state === 'expanded' ? [dm.MOCK_NOTICES.items[0]?.id ?? ''] : [],
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'stu-13',
    title: 'STU-13 My reports',
    route: '/me/reports',
    states: ['populated', 'loading', 'empty', 'offline', 'error'],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/me/reports">
        <MyReportsView
          key={state}
          data={state === 'empty' ? { items: [], nextCursor: null } : rm.MOCK_MY_REPORTS}
          nextHref={state === 'populated' ? '/me/reports?cursor=bW9yZQ' : null}
          preview={{
            state:
              state === 'loading' || state === 'offline' || state === 'error' ? state : undefined,
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'adm-14',
    title: 'ADM-14 Reports queue',
    route: '/admin/reports',
    usesRole: true,
    states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => reportsQueuePage(c),
  },
  {
    id: 'adm-23',
    title: 'ADM-23 Model tests list',
    route: '/admin/model-tests',
    usesRole: true,
    states: ['success', 'create', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => modelTestsListPage(c, c.state === 'create'),
  },
  {
    id: 'adm-24',
    title: 'ADM-24 Model test editor',
    route: '/admin/model-tests/[examId]',
    usesRole: true,
    states: ['draft', 'published', 'empty', 'loading', 'error', 'offline', 'forbidden'],
    render: (c) => modelTestEditorPage(c),
  },
  {
    id: 'ov-42',
    title: 'OV-42 Question picker',
    route: '/admin/model-tests/[examId] (drawer)',
    usesRole: true,
    states: ['results', 'loading', 'empty', 'error'],
    render: (c) =>
      modelTestEditorPage({ ...c, state: 'draft' }, 'picker', {
        picker:
          c.state === 'loading'
            ? 'loading'
            : c.state === 'error'
              ? 'error'
              : c.state === 'empty'
                ? mm.MOCK_PICKER_EMPTY
                : mm.MOCK_PICKER_PAGE,
      }),
  },
  {
    id: 'ov-43',
    title: 'OV-43 Publish model test',
    route: '/admin/model-tests/[examId] (modal)',
    usesRole: true,
    states: ['open', 'error'],
    render: (c) =>
      modelTestEditorPage({ ...c, state: 'draft' }, 'publish', {
        clean: c.state === 'open',
        ...(c.state === 'error'
          ? { publishError: getDict(c.lang).modelTestsAdmin.errors.bad_window }
          : {}),
      }),
  },
  {
    id: 'adm-15',
    title: 'ADM-15 Payments queue',
    route: '/admin/payments',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => paymentsListPage(c),
  },
  {
    id: 'adm-16',
    title: 'ADM-16 Payment detail',
    route: '/admin/payments/[paymentId]',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: [
      'pending',
      'under-paid',
      'approved',
      'rejected',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) => paymentDetailPage(c),
  },
  {
    id: 'adm-17',
    title: 'ADM-17 Plans list',
    route: '/admin/plans',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['success', 'loading', 'error', 'offline', 'forbidden'],
    render: (c) => plansListPage(c),
  },
  {
    id: 'adm-18',
    title: 'ADM-18 Plan editor',
    route: '/admin/plans/[planId]',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: [
      'edit',
      'new',
      'free',
      'saved',
      'validation',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) => planEditorPage(c),
  },
  {
    id: 'adm-19',
    title: 'ADM-19 Receiving accounts',
    route: '/admin/payment-accounts',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['success', 'empty', 'loading', 'error', 'offline', 'forbidden'],
    render: (c) => accountsPage(c),
  },
  {
    id: 'ov-33',
    title: 'OV-33 Grant / revoke membership',
    route: '/admin/payments/[paymentId] (modal)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['grant', 'revoke', 'error'],
    render: (c) =>
      paymentDetailPage(c, {
        data: c.state === 'revoke' ? pam.MOCK_PAYMENT_APPROVED : pam.MOCK_PAYMENT_PENDING,
        overlay: c.state === 'revoke' ? 'revoke' : 'grant',
        ...(c.state === 'error'
          ? { error: getDict(c.lang).adminPayments.errors.INVALID_PLAN }
          : {}),
      }),
  },
  {
    id: 'ov-36',
    title: 'OV-36 Approve payment',
    route: '/admin/payments/[paymentId] (modal)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['open', 'reason-required', 'error'],
    render: (c) =>
      paymentDetailPage(c, {
        data: c.state === 'reason-required' ? pam.MOCK_PAYMENT_UNDERPAID : pam.MOCK_PAYMENT_PENDING,
        overlay: 'approve',
        ...(c.state === 'error'
          ? { error: getDict(c.lang).adminPayments.errors.ALREADY_APPROVED }
          : {}),
      }),
  },
  {
    id: 'ov-37',
    title: 'OV-37 Reject payment',
    route: '/admin/payments/[paymentId] (modal)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['open', 'error'],
    render: (c) =>
      paymentDetailPage(c, {
        overlay: 'reject',
        ...(c.state === 'error' ? { error: getDict(c.lang).adminPayments.errors.NOT_PENDING } : {}),
      }),
  },
  {
    id: 'ov-38',
    title: 'OV-38 Edit pending payment',
    route: '/admin/payments/[paymentId] (drawer)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['open', 'error'],
    render: (c) =>
      paymentDetailPage(c, {
        overlay: 'edit',
        ...(c.state === 'error' ? { error: getDict(c.lang).adminPayments.errors.NO_CHANGE } : {}),
      }),
  },
  {
    id: 'ov-39',
    title: 'OV-39 Reopen rejected payment',
    route: '/admin/payments/[paymentId] (modal)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['open', 'conflict'],
    render: (c) =>
      paymentDetailPage(c, {
        data: pam.MOCK_PAYMENT_REJECTED,
        overlay: 'reopen',
        ...(c.state === 'conflict'
          ? {
              error: getDict(c.lang).adminPayments.errors.TRX_HELD,
              heldId: '018f0000-0000-7000-8000-000000000802',
            }
          : {}),
      }),
  },
  {
    id: 'ov-40',
    title: 'OV-40 Reverse approved payment',
    route: '/admin/payments/[paymentId] (modal)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['open', 'error'],
    render: (c) =>
      paymentDetailPage(c, {
        data: pam.MOCK_PAYMENT_APPROVED,
        overlay: 'reverse',
        ...(c.state === 'error'
          ? { error: getDict(c.lang).adminPayments.errors.NOT_APPROVED }
          : {}),
      }),
  },
  {
    id: 'ov-41',
    title: 'OV-41 Receiving account',
    route: '/admin/payment-accounts (drawer)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['new', 'edit', 'error'],
    render: (c) =>
      accountsPage(
        c,
        c.state === 'edit' ? 'edit' : 'new',
        c.state === 'error' ? getDict(c.lang).adminAccounts.errors.failed : undefined,
      ),
  },
  {
    id: 'ov-11',
    title: 'OV-11 Report a mistake',
    route: 'PUB-07, STU-02, PUB-06 (sheet)',
    states: [
      'open',
      'picked',
      'sending',
      'throttle-guest',
      'throttle-user',
      'failed',
      'done',
      'merged',
      'offline',
    ],
    render: ({ state, lang }) => (
      <StudentShell copy={studentCopyByLang()} lang={lang} pathname="/q/Q3RT8WX">
        <ReportButton
          key={state}
          code="Q3RT8WX"
          preview={{
            open: true,
            signedIn: state !== 'throttle-guest' && state !== 'open',
            phase:
              state === 'sending'
                ? 'sending'
                : state === 'done'
                  ? 'done'
                  : state === 'merged'
                    ? 'merged'
                    : 'form',
            category: state === 'open' ? undefined : 'WRONG_ANSWER',
            comment: state === 'picked' ? 'উত্তর গ হওয়ার কথা।' : undefined,
            problem:
              state === 'throttle-guest'
                ? 'throttleGuest'
                : state === 'throttle-user'
                  ? 'throttleUser'
                  : state === 'failed'
                    ? 'failed'
                    : null,
            offline: state === 'offline',
          }}
        />
      </StudentShell>
    ),
  },
  {
    id: 'ov-34',
    title: 'OV-34 Not a mistake / duplicate',
    route: '/admin/reports (modal)',
    usesRole: true,
    states: ['open', 'reason-required', 'duplicate', 'fixed'],
    render: (c) =>
      reportsQueuePage(
        { ...c, state: 'success' },
        {
          dialog: {
            kind: 'resolve',
            outcome:
              c.state === 'duplicate' ? 'DUPLICATE' : c.state === 'fixed' ? 'FIXED' : 'REJECTED',
            code: 'Q3RT8WX',
          },
          reasonError: c.state === 'reason-required',
        },
      ),
  },
  {
    id: 'ov-35',
    title: 'OV-35 Hide question (copyright)',
    route: '/admin/reports (modal)',
    usesRole: true,
    states: ['open', 'failed'],
    render: (c) =>
      reportsQueuePage(
        { ...c, state: 'success' },
        { dialog: { kind: 'hide', code: 'Q7BKM02' }, failed: c.state === 'failed' },
      ),
  },
  {
    id: 'sys-01',
    title: 'SYS-01 Not found',
    route: '404',
    states: ['student', 'staff'],
    render: ({ state, lang }) => <NotFoundView t={getDict(lang)} staff={state === 'staff'} />,
  },
  {
    id: 'sys-02',
    title: 'SYS-02 Error',
    route: '500',
    states: ['with-reference', 'no-reference'],
    render: ({ state, lang }) => (
      <ErrorView
        t={getDict(lang)}
        referenceId={state === 'with-reference' ? REFERENCE_ID : undefined}
      />
    ),
  },
  {
    id: 'sys-03',
    title: 'SYS-03 Forbidden',
    route: '403',
    states: ['student', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN', 'STAFF'],
    render: ({ state, lang }) => (
      <ForbiddenView
        t={getDict(lang)}
        neededRole={state === 'student' ? undefined : (state as NeededRole)}
      />
    ),
  },
  {
    id: 'adm-20',
    title: 'ADM-20 Users',
    route: '/admin/users',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => usersListPage(c),
  },
  {
    id: 'adm-21',
    title: 'ADM-21 User detail',
    route: '/admin/users/[userId]',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: [
      'student',
      'editor',
      'suspended',
      'super-admin',
      'loading',
      'error',
      'offline',
      'forbidden',
    ],
    render: (c) => userDetailPage(c),
  },
  {
    id: 'adm-22',
    title: 'ADM-22 Notices',
    route: '/admin/notices',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['success', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => noticesAdminPage(c),
  },
  {
    id: 'adm-25',
    title: 'ADM-25 Settings',
    route: '/admin/settings',
    usesRole: true,
    defaultRole: 'SUPER_ADMIN',
    states: ['success', 'stored-invalid', 'loading', 'error', 'offline', 'forbidden'],
    render: (c) => settingsAdminPage(c),
  },
  {
    id: 'adm-26',
    title: 'ADM-26 Audit log',
    route: '/admin/audit',
    usesRole: true,
    defaultRole: 'SUPER_ADMIN',
    states: ['all', 'own', 'loading', 'empty', 'error', 'offline', 'forbidden'],
    render: (c) => auditPage(c),
  },
  {
    id: 'ov-29',
    title: 'OV-29 Confirm setting change',
    route: '/admin/settings (modal)',
    usesRole: true,
    defaultRole: 'SUPER_ADMIN',
    states: ['number', 'text', 'switch-impact', 'switch-clean', 'error'],
    render: (c) =>
      settingsAdminPage(
        { ...c, state: 'success' },
        {
          edit:
            c.state === 'text'
              ? { key: 'paymentVerificationEta', draft: 'সাধারণত ১২ ঘণ্টার মধ্যে' }
              : c.state === 'switch-impact'
                ? { key: 'requireExplanationToPublish', draft: true }
                : c.state === 'switch-clean'
                  ? { key: 'requireChapterMappingToPublish', draft: true }
                  : {
                      key: 'guestRevealsPerDay',
                      draft: '20',
                      ...(c.state === 'error'
                        ? { error: getDict(c.lang).adminPlatform.common.errors.INVALID_VALUE }
                        : {}),
                    },
        },
      ),
  },
  {
    id: 'ov-30',
    title: 'OV-30 Notice drawer',
    route: '/admin/notices (drawer)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['new', 'edit', 'error'],
    render: (c) =>
      noticesAdminPage(
        { ...c, state: 'success' },
        {
          drawer: c.state === 'new' ? 'new' : { editId: plm.MOCK_NOTICES.items[1]?.id ?? '' },
          ...(c.state === 'error'
            ? { error: getDict(c.lang).adminPlatform.common.errors.INVALID_WINDOW }
            : {}),
        },
      ),
  },
  {
    id: 'ov-31',
    title: 'OV-31 Change roles',
    route: '/admin/users/[userId] (modal)',
    usesRole: true,
    defaultRole: 'SUPER_ADMIN',
    states: ['editor', 'student', 'error'],
    render: (c) =>
      userDetailPage(
        { ...c, state: 'success' },
        {
          kind: c.state === 'student' ? 'student' : 'editor',
          overlay: 'access',
          gate: 'role.assign',
          ...(c.state === 'error'
            ? { error: getDict(c.lang).adminPlatform.common.errors.LAST_SUPER_ADMIN }
            : {}),
        },
      ),
  },
  {
    id: 'ov-32',
    title: 'OV-32 Suspend / restore user',
    route: '/admin/users/[userId] (modal)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['suspend', 'restore', 'error'],
    render: (c) =>
      userDetailPage(
        { ...c, state: 'success' },
        {
          kind: c.state === 'restore' ? 'suspended' : 'student',
          overlay: c.state === 'restore' ? 'restore' : 'suspend',
          gate: 'user.suspend',
          ...(c.state === 'error'
            ? { error: getDict(c.lang).adminPlatform.common.errors.SUPER_ADMIN_PROTECTED }
            : {}),
        },
      ),
  },
  {
    id: 'ov-44',
    title: 'OV-44 Keyboard shortcuts',
    route: '/admin (? key)',
    usesRole: true,
    defaultRole: 'ADMIN',
    states: ['open'],
    render: (c) => shortcutsPage(c),
  },
];

export function findEntry(id: string): Entry | undefined {
  return ENTRIES.find((e) => e.id === id);
}
