import type { ReactNode } from 'react';
import type { Role } from '@hsc/db';
import { getDict, type Lang } from '@/i18n';
import { canStartImport, visibleNav } from '@/lib/admin-nav';
import { LoginView, type LoginStatus } from '@/components/auth/login-view';
import { ForgotView, type ForgotStatus } from '@/components/auth/forgot-view';
import { ResetView, type ResetStatus } from '@/components/auth/reset-view';
import { VerifyView, type VerifyStatus } from '@/components/auth/verify-view';
import { DevicesView, type DevicesStatus } from '@/components/auth/devices-view';
import { AdminHomeView, type AdminHomeStatus } from '@/components/admin/admin-home-view';
import {
  ErrorView,
  ForbiddenView,
  NotFoundView,
  type NeededRole,
} from '@/components/system/system-views';
import {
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
