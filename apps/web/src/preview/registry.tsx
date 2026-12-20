import type { ReactNode } from 'react';
import type { Role } from '@hsc/db';
import { getDict, type Lang } from '@/i18n';
import { canStartImport, visibleNav } from '@/lib/admin-nav';
import { can } from '@/lib/auth/authorize';
import { neededRoleFor } from '@/lib/auth/needed-role';
import { LoginView, type LoginStatus } from '@/components/auth/login-view';
import { ForgotView, type ForgotStatus } from '@/components/auth/forgot-view';
import { ResetView, type ResetStatus } from '@/components/auth/reset-view';
import { VerifyView, type VerifyStatus } from '@/components/auth/verify-view';
import { DevicesView, type DevicesStatus } from '@/components/auth/devices-view';
import { AdminHomeView, type AdminHomeStatus } from '@/components/admin/admin-home-view';
import { AcademicView, type AcademicStatus } from '@/components/admin/academic-view';
import { ExamBodiesView, type ExamBodiesStatus } from '@/components/admin/exam-bodies-view';
import type { TreePreview } from '@/components/admin/academic-tree';
import type { BodiesPreview } from '@/components/admin/exam-bodies-view';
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

const PHY_CH3 = 'phy-ch3';
const IMPACT_312 = {
  status: 'ready',
  impact: { questionCount: 312, descendantCount: 1, sourceCount: 0 },
} as const;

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
    id: 'ov-01',
    title: 'OV-01 Academic node drawer',
    route: '/admin/academic (drawer)',
    states: [
      'create-subject',
      'create-chapter',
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
];

export function findEntry(id: string): Entry | undefined {
  return ENTRIES.find((e) => e.id === id);
}
